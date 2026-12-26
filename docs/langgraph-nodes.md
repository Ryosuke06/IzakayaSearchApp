# 駅近と希望条件で居酒屋を探す8つの Node

[設計書](design.md) の目標構成。駅を確定してから2種類の店舗検索を並列に実行する。統合・判定・並び替えはまず架空データで検証し、実データへの適用前に利用条件を確認する。

~~~mermaid
flowchart TD
    S([START]) --> U["UserRequestNode<br/>駅名と店舗の希望を別々に整理"]
    U --> F["FetchStationNode<br/>Text Search で駅を特定"]
    F -->|駅が曖昧| R[駅名や地域を再確認]
    R --> Z([END])
    F -->|駅座標と希望検索語| T["FetchTextSearchNode<br/>希望との関連順に最大10件"]
    F -->|駅座標と半径| N["FetchNearbySearchNode<br/>半径内を距離順に最大10件"]
    T -->|textSearchResult| M["MergeCandidatesNode<br/>Place ID で統合・最大20件"]
    N -->|nearbySearchResult| M
    M -->|1件以上| E["EvaluateCandidatesNode<br/>駅近・検索元・予算・ビールを判定"]
    E --> O["SortCandidatesNode<br/>上位10件まで選ぶ"]
    O --> W["SaveResultsNode<br/>質問と対象の Place ID を保存"]
    M -->|両方0件・質問のみ| W
    W --> Z
~~~

## 共有 State と責務

| 項目 | 書き込み元 | 内容 |
| --- | --- | --- |
| `userRequest` | 起動時 | 送信時の入力原文、希望条件、検証済みの `radiusMeters`（初期値500） |
| `placeAPIRequest` | UserRequestNode | [駅の stationQuery と希望の placeQuery](plan-search-prompt.md) |
| `station` | FetchStationNode | 確定した駅の名前と座標。リクエスト内だけで利用 |
| `textSearchResult` | FetchTextSearchNode | 希望条件の検索結果と取得順 |
| `nearbySearchResult` | FetchNearbySearchNode | 距離順の検索結果 |
| `candidates` | MergeCandidatesNode | 店舗情報、両検索の出現フラグと元の順位。最大20件 |
| `evaluations` | EvaluateCandidatesNode | Place ID ごとの判定、理由、配点内訳 |
| `orderedIds` | SortCandidatesNode | 表示対象の ID を順位順に最大10件 |
| `questionId` | SaveResultsNode | 保存成功時の質問 ID |

## 並列処理と統合

- 各検索は別々の State 項目だけを更新する。両方の完了を待つ合流エッジを設定し、統合は1回だけ行う。片方が0件でも他方はすべて残す。API 障害は0件として扱わず、初期案ではエラーを返し保存しない。
- `place.id` をキーにする。名称だけで同一視しない。同じ ID は1店舗にまとめ、`source.textSearch` と `source.nearbySearch` を両方 true にする。店舗情報が食い違う場合の優先元は Nearby を初期案とし、応答の到着順に依存させない。
- 例として各10件で4件重複なら、両方4件、Text のみ6件、Nearby のみ6件の合計16件を評価する。10件に絞るのは並び替え後だけ。

## 判定と並び替え（配点は検証案）

| 条件 | 加点 | 根拠 |
| --- | ---: | --- |
| 指定半径内 | 40 | Nearby に含まれる、または許可された方法で範囲内と確認できる |
| 希望検索に登場 | 25 | Text に含まれる。すべての希望を満たす保証はない |
| 両方に登場 | 10 | 同じ Place ID が両検索で返った場合の追加点 |
| 予算の目安が一致 | 15 | 指定上限以下に価格帯が収まる |
| ビール提供あり | 10 | 希望があり `servesBeer` が true |

TypeScript で判定する。Text のみの店舗も表示対象。Nearby の上位10件に含まれないだけで圏外と判定しない。距離確認の方法は未決定で、確認できるまでは「距離未確認」として距離点を保留する。圏外と判明した場合も自動除外せず加点しない。これにより距離未確認の店舗が不利になる点は検証対象とする。

希望条件は一致・不一致・未確認を区別し、指定なしは評価対象外とする。価格帯が予算上限をまたぐ場合は未確認。雰囲気と飲み放題は検索語に反映しても個別の適合は断定しない。合計点の降順で並べ、同点なら Nearby 順、次に Text 順（未登場は各順位の末尾）を使う案とする。スコア・順位は保存しない。

## 実装との差分

- [nodeState.ts](../apps/ai-service/src/graphs/state/nodeState.ts) の単一の `topic` と `placeAPIResult` を上記の入出力に変更する。10件制限は検索ごとに適用し、統合用には別の型を用意する。
- [UserRequestNode.ts](../apps/ai-service/src/graphs/nodes/UserRequestNode.ts) のプロンプトを変更する。既存の [FetchPlaceAPINode.ts](../apps/ai-service/src/graphs/nodes/FetchPlaceAPINode.ts) は店舗の Text Search を担当する想定。駅取得、Nearby、統合の各 Node は追加予定。
- [EvaluateCandidatesNode.ts](../apps/ai-service/src/graphs/nodes/EvaluateCandidatesNode.ts) の export 名は現在 `EvaluateCandidateNode`。グラフ登録時に名称を統一する。
