# 検索から「希望条件に近い順」までの7つの Node

[設計書](design.md) に基づく目標構成。2026-12-24 時点で [UserRequestNode](../apps/ai-service/src/graphs/nodes/UserRequestNode.ts) と [FetchPlaceAPINode](../apps/ai-service/src/graphs/nodes/FetchPlaceAPINode.ts) は実装中。後続5つは設計段階。

~~~mermaid
flowchart TD
    S([START]) --> U["UserRequestNode<br/>希望から検索語を作る"]
    U --> P["FetchPlaceAPINode<br/>店舗候補を取得"]
    P --> B{"候補と利用条件"}
    B -->|0件・質問のみ| W["SaveResultsNode<br/>質問と対象IDを保存"]
    B -->|初期の実データ・公式順| W
    B -->|架空データまたは利用条件を確認済み| F["FetchWebsiteNode<br/>公式サイトを調査"]
    F --> X["ExtractStoreInfoNode<br/>店舗別に根拠を抽出"]
    X --> E["EvaluateCandidatesNode<br/>条件ごとに判定"]
    E --> O["SortCandidatesNode<br/>希望条件に近い順に並べる"]
    O --> W
    W --> Z([END])
~~~

分岐はサーバー側で決める。実データで追加調査を有効にするまでは、4つの追加 Node を通さない。Places の障害は0件として保存せず、Go にエラーを返す。

## Node と共有 State

各 Node は担当項目だけを更新する。[state.ts](../apps/ai-service/src/graphs/state.ts) の既存項目は最初の3つ。以降は追加案。元の入力と取得順は最後まで保持する。

| State | 書き込み元 | 内容 |
| --- | --- | --- |
| `userRequest` | グラフ起動時 | 元のフォーム値。以降は読み取り専用 |
| `placeAPIRequest` | UserRequestNode | Gemini から受け取った検索語を検証した結果 |
| `placeAPIResult` | FetchPlaceAPINode | [取得項目](places-text-search.md) に従い、候補を `places` に保持 |
| `websiteResults` | FetchWebsiteNode | 候補ごとのURL、取得日時、取得状態、必要な本文 |
| `storeFacts` | ExtractStoreInfoNode | 支店・コース単位の事実、参照URL、根拠箇所 |
| `evaluations` | EvaluateCandidatesNode | 条件別の判定、理由、対応する根拠 |
| `orderedIds` | SortCandidatesNode | 画面表示用の候補ID順。公式順の経路では未設定 |
| `questionId` | SaveResultsNode | Prisma のトランザクション成功後の質問ID |

各候補は内部のIDで対応付ける。並列処理の完了順で店を結び付けない。保存する店舗由来の値は対象の Place ID に限る。

## 公式サイトの調査と抽出

1. 対象候補ごとに、利用できる公式URLがあれば Tavily Extract を使う。なければ Tavily Search で店名・支店名・地域から探す。検索結果の先頭を自動採用せず、公式性と住所・支店の一致を確認する。
2. 公式サイトのコース・メニュー・個室ページを優先する。全サイトの再帰的なクロールは初期範囲外。同期 HTTP のため、まず候補5件までで時間と費用を測る案とする。上限を超えた店は「未調査」とし、候補から消さない。
3. 支店違い、抽出失敗、タイムアウト、情報の矛盾は理由を分け、その店舗の該当項目を未確認にする。他店の取得結果は利用する。
4. Gemini には対象本文だけを渡す。[抽出プロンプト](node-system-prompts.md) の結果を検証し、別コースの料金と飲み放題を合成しない。

## 条件判定と並び替え

`EvaluateCandidatesNode` は元の希望と検証済みの事実を比較する。各条件は `matched`（根拠あり）、`unmatched`（明確な不一致）、`unknown`（判断できない）のいずれか。複数コースがある場合、同じコースで必須条件を満たせるかを確認する。1コースの不一致だけで店舗全体を不適合と断定しない。

例として「6人・1人5,000円以内・生ビール込み飲み放題が必須、静かな個室希望」を考える。公式ページに「税込4,500円、6名利用可、生ビール込み飲み放題、4〜8名用完全個室」とあれば、必須条件と個室は一致する。静かさと当日の空席は未確認のままにする。

`SortCandidatesNode` は次の順で表示する。必須条件に不一致が1つでもあれば、ほかに未確認があっても第3群とする。

1. 必須条件がすべて一致した店。必須条件の指定がない場合もここに含める。
2. 必須条件に未確認が残る店。
3. 必須条件に明確な不一致がある店。適合候補から分け、違いを明示する。

**初期の計算案**　同じ群で、一致した優先条件の重みの合計が大きい順にする。重み未指定なら均等配分し、希望なしや同点では取得順を維持する。不一致と未確認はどちらも加点せず、表示理由は区別する。元の入力にない条件を加点しない。[検証例](node-tests.md)
