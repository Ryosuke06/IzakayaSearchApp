# 本番の Node とシステムプロンプト

[初期の本番フロー](langgraph-nodes.md) で Gemini を呼ぶのは **UserRequestNode のみ**。ほかの処理は TypeScript で実行する。

| Node | 入力 | 処理と出力 |
| --- | --- | --- |
| `UserRequestNode` | `userRequest` | [検索語の抽出プロンプト](plan-search-prompt.md) で生成した JSON を検証し、`searchPlan` だけを更新する。 |
| `fetchCandidates` | `searchPlan.topic` | 検索語を空白で連結し、[Text Search](places-text-search.md) の結果を `candidates` に格納する。 |
| `saveResults` | `userRequest`、`searchPlan`、保存対象の Place ID | Prisma で質問と対象 ID を保存する。候補の詳細は保存しない。 |

### 先頭 Node からの更新例

~~~json
{"searchPlan":{"topic":["新宿駅","居酒屋","飲み放題","個室","落ち着いた雰囲気"]}}
~~~

人数・予算・自由記述は共有 State の `userRequest` に残る。次の Node はこの時点で店舗一覧を受け取らず、自分で取得する。

現行の `PlanSearchSchema` は検索語のみを定義している。作成中の Node が要求する4項目を採用する場合は、[拡張案](plan-search-prompt.md) に合わせて出力検証も拡張する。

開発時のモックと検証用プロンプトは [テスト専用資料](node-tests.md) にまとめた。
