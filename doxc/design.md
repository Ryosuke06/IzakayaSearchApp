# Izakaya Finder 設計書

2026-12-24 更新。公式サイトからの情報抽出、希望条件の判定、並び替えを分けた7つの Node を採用する。構成は設計段階。まず架空データで全経路を検証する。

## 1. 目的と利用体験

幹事が場所、人数、予算、雰囲気、飲み放題などの希望を一度に伝え、候補を比較できる検索型アプリを作る。質問ごとに独立した検索を行い、1回の質問に対して0件以上の店舗候補をまとめて返す。前の質問を暗黙に引き継がない。

例として「新宿で4人、1人4,000円以内。駅から近いと嬉しい。飲み放題は必須」と入力した場合、予算の上限と飲み放題を必須条件、駅からの近さを優先条件として扱う。画面では確認できた条件と未確認の条件を区別する。

初期範囲は質問入力、同期検索、結果表示、質問と候補IDの保存。チャット、履歴一覧、非同期ジョブ、進捗配信、Langfuse は初期範囲外とする。

## 2. 構成と責務

~~~mermaid
flowchart LR
    UI[React + Vite] -->|招待制ログイン| Auth[Amazon Cognito]
    UI -->|質問とトークン| Go[Go API]
    Go -->|同期HTTP| Node[Node.js + Hono]
    Node --> Graph[LangGraph]
    Graph -->|質問と希望条件| Gemini[Gemini]
    Graph -->|検索条件| Places[Google Places API]
    Graph -.->|利用条件を確認した対象のみ| Web[Tavily Search / Extract]
    Graph -.->|抽出を許可された本文のみ| Gemini
    Graph -->|Prisma| DB[(PostgreSQL)]
~~~

| 配置予定 | 責務 |
| --- | --- |
| apps/web/ | 質問入力、送信中の表示、候補・該当なし・エラーの表示 |
| apps/backend/ | 招待制。Go で Cognito のトークンを検証し、認証前の検索を拒否する。入力検証、ai-service 呼び出し、タイムアウトとエラーの変換 |
| apps/ai-service/ | Hono の内部API、LangGraph の実行、店舗検索、条件の照合、Prisma による保存 |

Go は Question と Result を直接更新しない。DB 接続情報と外部 API キーは ai-service で管理する。応答は ai-service から Go を経由して画面に返す。

## 3. 検索の流れ

1. 招待した利用者の質問を Go が検証する。元の入力は `userRequest` に残し、`UserRequestNode` が検索語を `placeAPIRequest.topic` に追加する。
2. `FetchPlaceAPINode` が [Text Search](places-text-search.md) で候補を取得する。0件なら質問だけを保存する。
3. `FetchWebsiteNode` は候補ごとに公式サイトを特定し、`ExtractStoreInfoNode` が本文から価格・飲み放題・個室などを根拠付きで抽出する。
4. `EvaluateCandidatesNode` が希望条件ごとに一致・不一致・未確認を判定し、`SortCandidatesNode` が希望条件に近い順に並べる。どちらも TypeScript で実行する。
5. `SaveResultsNode` が質問と保存対象の Place ID を関連付ける。結果は Go 経由で返し、画面に出典を表示する。

**初期の実データ経路**　追加調査と独自の並び替えは無効にする。Google Places の候補は取得順のまま返す。招待制でも外部データの利用条件は別途確認する。分岐と判定例は [Node 設計](langgraph-nodes.md) を参照。

### 入力と結果の対応

[共有 State と各 Node の役割](langgraph-nodes.md) に従い、検索ごとに送信時の入力を保持する。結果画面の「今回の希望」は `userRequest` から表示する。検索中にフォームが編集されても、送信済みの条件と混ぜない。

飲み放題・個室・雰囲気は希望があれば検索語に含める。初期の取得項目では該当するかを直接確認できないため、検索語と店舗ごとの確認結果を区別する。必須条件を自動で緩めない。

| 状況 | 表示例 | 候補の扱い |
| --- | --- | --- |
| 希望に合う項目を確認できた | ビール提供あり | 飲み放題に含まれるかは別途未確認 |
| 必須条件を満たさない | ビール必須・提供なし | 適合候補に含めない |
| 店舗ごとの情報が欠けている | ビール提供は未確認 | 提供なしと断定しない |
| 検索語にのみ反映した | 飲み放題・個室・落ち着いた雰囲気は検索に使用、店舗ごとの対応は未確認 | 一覧の上で知らせ、必須条件の適合を断定しない |
| 検索にも判定にも使えなかった | 今回の判定対象外 | 元の希望とともに示す |

初期の実データでは店舗の表示順を維持する。追加調査を行う経路では、根拠を確認できた条件だけ判定を更新する。候補はあるが必須条件をすべて確認できた店がない場合は「すべての必須条件の一致を確認できた店舗はありません」と伝え、検索結果が0件の場合と区別する。

**検索計画の誤り**　入力が4人なのに AI が2人と解釈した場合は、検索前に矛盾を検出し、その計画を使わない。入力自体が矛盾する場合は利用者に確認を求める。

## 4. 保存するデータ

PostgreSQL 1つに Question と Result の2テーブルを置く。Result の1行は1店舗への参照を表す。以下は論理設計案。

~~~mermaid
erDiagram
    Question ||--o{ Result : has
    Question {
        uuid id PK
        string question
        json conditions
        json weights
        datetime createdAt
    }
    Result {
        uuid questionId FK
        string placeId
    }
~~~

- `Question.question` には送信された質問原文を、`conditions` には元のフォーム条件と検証済みの検索条件を区別して保持する。`weights` には検証済みの重みを保存する。質問原文のないフォーム送信時の扱いは未決定。検索語から原文を再構成しない。
- Result は questionId と placeId の複合主キーで同一質問内の重複を防ぐ。異なる質問には同じ店舗を紐付けられる。
- 店舗由来の保存項目は Place ID のみ。店名、住所、座標、口コミ、評価、独自スコア、順位、推薦文、API 応答全体は保存しない。ログにも応答本文を残さない。
- 正常終了時に質問と候補IDを1トランザクションで保存する案とする。該当なしは質問のみ保存し、検索失敗とは区別する。
- 将来の再表示時は必要な店舗情報を再取得する。検索当時の情報や順位の再現は保証しない。

## 5. 追加調査を実データで有効にする前の確認事項

- **取得**　Google 由来の店名・住所・URL を Tavily に渡す用途と、対象サイトの自動取得条件を個別に確認する。URL が取得できただけでは自動取得を開始しない。
- **加工**　本文の Gemini への送信、抽出、条件判定、独自の並び替えをそれぞれ確認する。Google の生レスポンスは Gemini に渡さない。
- **保存**　取得本文・抽出結果・判定・表示順はリクエスト内だけで扱う。外部サービスのログや保持条件も確認する。
- **表示**　Google の帰属表示と、公式サイトの情報や根拠リンクの表示条件を確認する。

- Place ID の保存と、候補一式の蓄積・独自採点は別々に確認する。検索結果の保存対象を全候補とするか利用者が選択した店舗に限るかは未決定。
- 独自採点の利用条件を確認するまでは、実データでの表示には公式の検索順を使う案とする。
- 参照先は [Places API ポリシー](https://developers.google.com/maps/documentation/places/web-service/policies) と [Google Maps Platform 利用規約](https://cloud.google.com/maps-platform/terms)。
- API の入出力、制限時間とキャンセルの伝播、質問の保持期間と削除方法は実装前に決める。

## 6. 関連資料

- [7つの Node と共有 State](langgraph-nodes.md)
- [プロンプトと処理の分担](node-system-prompts.md)
- [開発専用の検証項目・架空データ・採点例](node-tests.md)
