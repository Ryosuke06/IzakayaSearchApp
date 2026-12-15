# Izakaya Finder 設計書

2026-12-13 初版。新規開発の設計段階。以下の構成は未実装。

## 1. 目的と利用体験

幹事が場所、人数、予算、雰囲気、飲み放題などの希望を一度に伝え、候補を比較できる検索型アプリを作る。質問ごとに独立した検索を行い、1回の質問に対して0件以上の店舗候補をまとめて返す。前の質問を暗黙に引き継がない。

例として「新宿で4人、1人4,000円以内。駅から近いと嬉しい。飲み放題は必須」と入力した場合、予算の上限と飲み放題を必須条件、駅からの近さを優先条件として扱う。画面では確認できた条件と未確認の条件を区別する。

初期範囲は質問入力、同期検索、結果表示、質問と候補IDの保存。チャット、履歴一覧、非同期ジョブ、進捗配信、Langfuse は初期範囲外とする。

## 2. 構成と責務

~~~mermaid
flowchart LR
    UI[React + Vite] -->|質問| Go[Go API]
    Go -->|同期HTTP| Node[Node.js + Hono]
    Node --> Graph[LangGraph]
    Graph -->|質問と希望条件| Gemini[Gemini]
    Graph -->|検索条件| Places[Google Places API]
    Graph --> Rank[TypeScript の評価関数]
    Graph -->|Prisma| DB[(PostgreSQL)]
~~~

| 配置予定 | 責務 |
| --- | --- |
| apps/web/ | 質問入力、送信中の表示、候補・該当なし・エラーの表示 |
| apps/backend/ | ブラウザ向けの窓口。入力検証、ai-service 呼び出し、タイムアウトとエラーの変換 |
| apps/ai-service/ | Hono の内部API、LangGraph の実行、店舗検索、採点、Prisma による保存 |

Go は Question と Result を直接更新しない。DB 接続情報と外部 API キーは ai-service で管理する。応答は ai-service から Go を経由して画面に返す。

## 3. 検索の流れ

1. React が質問を送信し、Go が空欄や人数・予算の不正値を検証する。
2. Gemini がユーザー入力から検索条件、必須条件、評価の重みを抽出する。店舗情報は渡さない。Node.js が出力の型、範囲、重みの合計を検証する。
3. Google Places API から表示に必要な項目を取得する。飲み放題やビールの有無を店名や価格帯だけで断定しない。
4. LangGraph の固定ノードから TypeScript の評価関数を呼ぶ。必須条件を確認してから優先条件を採点する。外部データに対する独自採点の扱いは第5節に従う。
5. ai-service が質問と保存対象の Place ID を関連付け、結果を Go に返す。画面では必要な出典を表示する。

### 採点の設計案

まず架空の店舗で検証する。各評価値を0〜100に正規化し、重みの合計を1として加重平均を求める。予算90点、距離80点、重みがそれぞれ0.6と0.4なら合計86点。必須条件が不明な候補は適合確定の候補から分ける。欠損値の扱いと同点時の順序は実装前に決める。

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

- Question は質問本文、ユーザー入力由来の検索条件と重み、作成日時を保持する。
- Result は questionId と placeId の複合主キーで同一質問内の重複を防ぐ。異なる質問には同じ店舗を紐付けられる。
- 店舗由来の保存項目は Place ID のみ。店名、住所、座標、口コミ、評価、独自スコア、順位、推薦文、API 応答全体は保存しない。ログにも応答本文を残さない。
- 正常終了時に質問と候補IDを1トランザクションで保存する案とする。該当なしは質問のみ保存し、検索失敗とは区別する。
- 将来の再表示時は必要な店舗情報を再取得する。検索当時の情報や順位の再現は保証しない。

## 5. 実データ投入前の確認事項

- Place ID の保存と、候補一式の蓄積・独自採点は別々に確認する。検索結果の保存対象を全候補とするか利用者が選択した店舗に限るかは未決定。
- 独自採点の利用条件を確認するまでは、実データでの表示には公式の検索順を使う案とする。独自採点は架空データで検証する。
- 参照先は [Places API ポリシー](https://developers.google.com/maps/documentation/places/web-service/policies) と [Google Maps Platform 利用規約](https://cloud.google.com/maps-platform/terms)。
- API の入出力、制限時間とキャンセルの伝播、質問の保持期間と削除方法は実装前に決める。

## 6. 最初の検証項目

- 同じ候補と重みから同じ得点が得られ、重みを変更すると期待どおり順位が変わる。
- 必須条件が未確認の店舗を条件適合として表示しない。
- 1つの質問に複数の店舗を紐付けられ、同一質問内で Place ID が重複しない。
- 0件、入力不正、外部API障害、タイムアウト、保存失敗を区別し、画面の送信中表示が解除される。
- DB とログに店舗情報の本文やランキングが残らない。
