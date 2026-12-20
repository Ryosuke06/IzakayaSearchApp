# 本番の検索フローと共有 State

[v2 設計書](design.md) に基づく初期の本番構成案。[UserRequestNode](../apps/ai-service/src/graphs/nodes/UserRequestNode.ts) は作成中で、[agent.ts](../apps/ai-service/src/graphs/agent.ts) の登録名と遷移は未確定。

~~~mermaid
flowchart TD
    S([START]) -->|userRequest| P["UserRequestNode<br/>検索計画を作る"]
    P -->|検証済みの searchPlan.topic| F["fetchCandidates<br/>店舗を検索する"]
    F -->|候補あり| W["saveResults<br/>質問と保存対象の ID を記録する"]
    F -->|0件・質問のみ| W
    W --> E([END])
~~~

Go が入力を検証し、Hono が質問ごとに新しいグラフ実行を開始する。図は正常経路を示す。独自採点の利用条件が確定するまで公式の検索順を維持する。[`rankCandidates` の検証](node-tests.md) は本番経路から分ける。

## 共有 State の更新方針

矢印は実行順を表す。各 Node は同じ `IzakayaState` を参照し、自分が変更する項目だけを返す。以下は [state.ts](../apps/ai-service/src/graphs/state.ts) に追加する設計案。

| State の項目 | 書き込むタイミング | 使い方 |
| --- | --- | --- |
| `userRequest` | グラフ起動時に一度だけ | フォーム値と、別途受け取る場合は質問原文を保持。以降は読み取り専用。 |
| `searchPlan` | `UserRequestNode` | 検索語と、拡張後は検証済みの条件・重みを格納する。 |
| `candidates` | `fetchCandidates` | 取得順の候補を保持する。空配列は検索成功で0件を示す。 |

たとえば先頭 Node が `return { searchPlan: validatedPlan }` を返すと、後続 Node は元の `userRequest.people` と生成した `searchPlan.topic` の両方を読める。検索語に含まれない条件も元の入力から参照する。結果画面は `userRequest` と `candidates` を参照し、[条件ごとの違い](design.md) を示す。

## 各 Node の役割

各 Node の指示文と検証例は [Node 別システムプロンプト](node-system-prompts.md)、検索語の分け方は [UserRequestNode の詳細](plan-search-prompt.md) を参照。

| Node | 受け取るもの | 処理と次に渡すもの |
| --- | --- | --- |
| `UserRequestNode` | `userRequest` | Gemini が生成した検索語を検証し、`searchPlan` のみ更新する。拡張後は条件と重みも検証する。 |
| `fetchCandidates` | `searchPlan.topic` | [Text Search の FieldMask](places-text-search.md) を指定して1回検索し、候補を取得順に返す。飲み放題・個室・雰囲気は検索語に反映しても未確認とする。 |
| `saveResults` | `userRequest`、`searchPlan`、保存対象の Place ID | ai-service が Prisma で `Question` と `Result` を1トランザクションで保存する。0件なら `Question` のみ保存する。表示用の候補は実行中の State に残し、Hono から Go 経由で画面に返す。 |

## 実装時に確認すること

- **State**　現在の `UserRequestSchema` と `PlanSearchSchema` は独立している。共有 State を定義し、グラフと各 Node の型を揃える。予算の選択肢にない4,000円は原文で保持し、5,000円に切り上げない。
- **0件と失敗**　検索が正常に完了し、候補が空の場合だけ0件として扱う。条件の検証失敗、外部 API 障害、タイムアウト、保存失敗はエラーとして Go に返す。
- **保存と表示**　全候補と利用者が選んだ店舗のどちらを保存対象にするかは未決定。店舗由来の保存項目は Place ID に限定する。独自スコア、順位、店舗の詳細、API 応答本文は DB やログに残さない。画面には必要な出典と、確認済み・未確認の区別を表示する。
