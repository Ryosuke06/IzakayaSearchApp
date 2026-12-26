# Node ごとの処理とシステムプロンプト

[8つの Node](langgraph-nodes.md) のうち Gemini を呼ぶのは UserRequestNode だけ。Places の応答やクチコミの要約をプロンプトに含めない。

| Node | 指示・実装方針 |
| --- | --- |
| UserRequestNode | [検索語生成プロンプト](plan-search-prompt.md) で駅名と店舗の希望を分ける |
| FetchStationNode | stationQuery を Text Search に渡し、駅の座標を確定する |
| FetchTextSearchNode | placeQuery と駅周辺の位置指定で関連順に最大10件取得する |
| FetchNearbySearchNode | 並行して指定半径内（初期値500m）の居酒屋を距離順に最大10件取得する |
| MergeCandidatesNode | 両方の完了を待ち Place ID で統合する。片方だけの候補も残す |
| EvaluateCandidatesNode | TypeScript で条件・検索元ごとの判定と理由を付ける |
| SortCandidatesNode | 合計点と同点時の規則で上位10件まで選ぶ |
| SaveResultsNode | 質問・適用条件・対象の Place ID を保存する |

[検索の上限](places-text-search.md)や配点はコードで管理する。[検証用プロンプト](node-tests.md) は本番で使用しない。
