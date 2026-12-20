# 居酒屋検索の LangGraph と各 Node の役割

[v2 設計書の第3〜5節](design.md) をもとにした、4つの Node による設計案。1回の質問につきグラフを1回実行し、候補をまとめて返す。前回の検索状態は引き継がない。

2026-12-20 時点の先頭 Node の関数名は [UserRequestNode](../apps/ai-service/src/graphs/nodes/UserRequestNode.ts)。[agent.ts](../apps/ai-service/src/graphs/agent.ts) の登録名と遷移は未確定。図では関数名を採用した。

## 処理の流れ

Go が入力を検証し、Hono がグラフを起動する。図の四角が Node、ひし形が次の Node を選ぶ条件分岐を表す。

~~~mermaid
flowchart TD
    S([START]) -->|userRequest| P["UserRequestNode<br/>検索計画を作る"]
    P -->|searchPlan.topic| F["fetchCandidates<br/>店舗候補を取得する"]
    F --> C{"候補とデータの種類"}
    C -->|架空データで1件以上| R["rankCandidates<br/>必須条件を判定し、優先条件を採点する"]
    C -->|実データで1件以上・公式順を維持| W["saveResults<br/>質問と保存対象のIDを記録する"]
    C -->|0件・質問のみ| W
    R --> W
    W --> E([END])
~~~

独自採点の利用条件を確認するまでは、Google Places の候補を公式の検索順で表示する案とする。採点の検証には架空データを使う。検証時の保存先もテスト用に分ける。

## 共有 State の更新方針

矢印は実行順を表す。各 Node は同じ `IzakayaState` を参照し、自分が変更する項目だけを返す。以下は [state.ts](../apps/ai-service/src/graphs/state.ts) に追加する設計案。

| State の項目 | 書き込むタイミング | 使い方 |
| --- | --- | --- |
| `userRequest` | グラフ起動時に一度だけ | フォーム値と、別途受け取る場合は質問原文を保持。以降は読み取り専用。 |
| `searchPlan` | `UserRequestNode` | 検索語と、拡張後は検証済みの条件・重みを格納する。 |
| `candidates` | `fetchCandidates` | 取得順の候補を保持する。空配列は検索成功で0件を示す。 |
| `rankedCandidates` | `rankCandidates` | 架空データの判定結果と順位を保持。採点を通らない経路では未設定。 |

たとえば先頭 Node が `return { searchPlan: validatedPlan }` を返すと、後続 Node は元の `userRequest.people` と生成した `searchPlan.topic` の両方を読める。検索語に含まれない条件も元の入力から参照する。実データの経路では採点を通らないため、画面表示に `rankedCandidates` を必須としない。

## 各 Node の役割

各 Node の指示文と検証例は [Node 別システムプロンプト](node-system-prompts.md)、検索語の分け方は [UserRequestNode の詳細](plan-search-prompt.md) を参照。

| Node | 受け取るもの | 処理と次に渡すもの |
| --- | --- | --- |
| `UserRequestNode` | `userRequest` | Gemini が生成した検索語を検証し、`searchPlan` のみ更新する。拡張後は条件と重みも検証する。 |
| `fetchCandidates` | 検索計画 | Google Places API から表示に必要な項目を取得し、候補を取得順に返す。テストでは架空の候補を返す。飲み放題やビールの有無は根拠がなければ「未確認」とする。 |
| `rankCandidates` | `userRequest`、`searchPlan`、架空の `candidates` | TypeScript の評価関数で必須条件を先に判定し、適合・不適合・未確認を区別する。適合した候補を優先条件の加重平均で並べ、判定結果とともに返す。 |
| `saveResults` | `userRequest`、`searchPlan`、保存対象の Place ID | ai-service が Prisma で `Question` と `Result` を1トランザクションで保存する。0件なら `Question` のみ保存する。表示用の候補は実行中の State に残し、Hono から Go 経由で画面に返す。 |

### 条件と重みを扱う拡張後の検索例

> 新宿で4人、1人4,000円以内。駅から近いと嬉しい。飲み放題は必須。

1. `UserRequestNode` が「新宿・4人」を検索条件、「4,000円以内・飲み放題」を必須条件、「駅の近さ」を優先条件に分ける。
2. `fetchCandidates` が架空の店舗 A・B・C を返す。全店が予算内で、A・B は飲み放題あり、駅に最も近い C は飲み放題が未確認とする。
3. `rankCandidates` は A・B を駅に近い順に並べる。C は未確認の候補として分ける。駅に近くても、必須条件を満たしたとは判定しない。
4. `saveResults` はテスト用の保存先に質問と対象 ID を記録する。店舗名や順位は保存しない。

## 実装時に確認すること

- **State**　現在の `UserRequestSchema` と `PlanSearchSchema` は独立している。共有 State を定義し、グラフと各 Node の型を揃える。予算の選択肢にない4,000円は原文で保持し、5,000円に切り上げない。
- **0件と失敗**　検索が正常に完了し、候補が空の場合だけ0件として扱う。条件の検証失敗、外部 API 障害、タイムアウト、保存失敗はエラーとして Go に返す。
- **保存と表示**　全候補と利用者が選んだ店舗のどちらを保存対象にするかは未決定。店舗由来の保存項目は Place ID に限定する。独自スコア、順位、店舗の詳細、API 応答本文は DB やログに残さない。画面には必要な出典と、確認済み・未確認の区別を表示する。
