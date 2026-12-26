# Izakaya Finder 設計書

2026-12-26 更新。駅近と希望条件の2方向から居酒屋を検索する。各10件、統合後最大20件を評価し、上位10件まで表示する。以下は MVP の目標仕様。実装との差分は [Node 設計](langgraph-nodes.md) を参照。

## 1. 目的と利用体験

| 優先順位 | 希望 | MVP での対応 |
| --- | --- | --- |
| 1 | 駅の近く | Nearby Search で半径内を距離順に取得。Text Search も同じ駅周辺を優先する |
| 2 | 希望の雰囲気 | 希望タグと自由記述を店舗検索語に反映し、クチコミの要約も表示する |
| 3 | 予算内 | 1人あたりの希望額と店舗の価格帯の目安を表示する |
| 4 | ビール・飲み放題 | ビールの提供有無を表示。生ビールや飲み放題の有無は未確認とする |

**検索半径は利用者が選択でき、初期値は500m。** 駅名の隣に「300m・500m・1km」の選択欄を置く案とする。送信値はメートル単位の `radiusMeters`。未指定時のみ500を補い、不正な値は検索前にエラーにする。画面には「新宿駅周辺・半径500mを優先」と示す。Text Search は圏外も返すため、半径外・距離未確認の候補にはその旨を明示する。駅の代表点からの距離であり、出口からの徒歩距離や所要時間は保証しない。

初期範囲は質問入力、同期検索、結果表示、質問と候補IDの保存。チャット、履歴一覧、非同期ジョブ、進捗配信、Langfuse は初期範囲外とする。

## 2. 構成と責務

~~~mermaid
flowchart LR
    UI[React + Vite] -->|招待制ログイン| Auth[Amazon Cognito]
    UI -->|質問とトークン| Go[Go API]
    Go -->|同期HTTP| Node[Node.js + Hono]
    Node --> Graph[LangGraph]
    Graph -->|質問と希望条件| Gemini[Gemini]
    Graph -->|駅の特定| Text[Places Text Search]
    Graph -->|希望条件と駅周辺の指定| Shop[Places Text Search]
    Graph -->|駅座標と検索半径| Nearby[Places Nearby Search]
    Graph -->|Prisma| DB[(PostgreSQL)]
~~~

| 配置予定 | 責務 |
| --- | --- |
| apps/web/ | 質問入力、送信中の表示、候補・該当なし・エラーの表示 |
| apps/backend/ | 招待制。Go で Cognito のトークンを検証し、認証前の検索を拒否する。入力検証、ai-service 呼び出し、タイムアウトとエラーの変換 |
| apps/ai-service/ | Hono の内部API、LangGraph の実行、店舗検索、条件の照合、Prisma による保存 |

Go は Question と Result を直接更新しない。DB 接続情報と外部 API キーは ai-service で管理する。応答は ai-service から Go を経由して画面に返す。

## 3. 検索の流れ

1. Go が認証と入力検証を行う。送信時の駅名・半径・人数・予算・希望を `userRequest` に保持する。フォーム編集で進行中の検索条件を変更しない。
2. `UserRequestNode` が駅名と店舗の希望を別の検索語に整理する。`FetchStationNode` が駅を特定し、同名駅で判断できないときは地域や路線の追加入力を求める。
3. 駅が確定したら [店舗の Text Search と Nearby Search](places-text-search.md) を並列実行する。各検索の上限は10件。希望条件や入力原文は保持する。
4. `MergeCandidatesNode` が Place ID で重複を除き、両方の検索元を記録する。片方だけの店舗も含め、最大20件を評価対象とする。
5. `EvaluateCandidatesNode` が希望条件との一致を判定し、`SortCandidatesNode` が上位10件まで選ぶ。両方に登場した店を加点する。[配点案と検証範囲](langgraph-nodes.md) を参照。
6. `SaveResultsNode` が質問と保存対象の Place ID を保存する。画面には適用した条件と出典を表示する。

**0件時**　両検索が成功してともに0件なら「候補が見つかりませんでした」と表示し、半径や希望条件の変更を案内する。検索範囲は自動で広げない。駅の未特定や通信障害は店舗0件と区別する。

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

- `Question.question` には送信された質問原文を、`conditions` には元のフォーム条件と検証済みの検索条件を区別して保持する。`conditions` に適用した `radiusMeters` を含める。`weights` は将来用で、MVP では空オブジェクトとする。質問原文のないフォーム送信時の扱いは未決定。検索語から原文を再構成しない。
- Result は questionId と placeId の複合主キーで同一質問内の重複を防ぐ。異なる質問には同じ店舗を紐付けられる。
- 店舗由来の保存項目は Place ID のみ。店名、住所、座標、口コミ、評価、独自スコア、順位、推薦文、API 応答全体は保存しない。ログにも応答本文を残さない。
- 正常終了時に質問と候補IDを1トランザクションで保存する案とする。該当なしは質問のみ保存し、検索失敗とは区別する。
- 将来の再表示時は必要な店舗情報を再取得する。検索当時の情報や順位の再現は保証しない。

## 5. 外部情報の利用範囲

- **取得**　Google Places の2段階検索を採用する。Tavily とホットペッパーによる情報補完は保留し、店舗名や URL を他社 API に送らない。
- **加工**　店舗情報を Gemini に送らない。雰囲気の自動判定、検索結果の統合、独自採点や並び替えは利用条件と判定精度を確認するまで実データで行わない。
- **保存**　駅の座標や要約はリクエスト内でのみ扱う。全候補の ID を保存するか利用者が選んだ店舗だけにするかは未決定。
- **表示**　Google Maps の帰属表示と[要約の表示要件](places-text-search.md)を守る。
- [Places API ポリシー](https://developers.google.com/maps/documentation/places/web-service/policies) と [Google Maps Platform 利用規約](https://cloud.google.com/maps-platform/terms) を参照。制限時間、キャンセルの伝播、質問の保持期間と削除方法は別途決める。

## 6. 関連資料

- [API 月額試算とアプリ全体で月900回の検索制限案](places-text-search.md#月間検索数と費用の目安)　通常の900検索で月約9円（税・インフラ費用を除く）。制限は未実装。

- [8つの Node と共有 State](langgraph-nodes.md)
- [プロンプトと処理の分担](node-system-prompts.md)
- [開発専用の検証項目・架空データ](node-tests.md)
