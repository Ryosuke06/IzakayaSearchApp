# 駅選択を含む居酒屋検索の動作確認

2027年1月2日にローカルの Hono API を curl で確認した記録。対象は [ai-service のルート](../apps/ai-service/src/app.ts) と [検索グラフ](../apps/ai-service/src/graphs/agent.ts)。Go API、Cognito、ブラウザからの通信は今回の確認範囲外。

## 確認結果

| 操作 | HTTP | レスポンスから確認できたこと |
| --- | --- | --- |
| 日本橋駅で検索 | 200 | `station_selection_required`。駅候補は4件 |
| 同じスレッドで東京都の日本橋駅を選択 | 200 | `complete`。店舗は10件で、店舗IDの重複は0件 |

10件とも `displayName.languageCode` は `en` だった。現在の実装では Text Search と Nearby Search の両方に `languageCode: "ja"` と `regionCode: "JP"` がある。日本語指定後の表示は再確認する。候補の件数、順序、言語は固定の期待値にしない。

## 再現手順

開発用 PostgreSQL とテーブルを用意し、`apps/ai-service` で `pnpm dev` を実行する。実検索は Gemini と Places API を利用し、正常終了時に検索履歴を保存する。再実行には料金が発生する場合がある。レスポンス全文や認証情報は記録に残さない。

### 1. 検索条件を送る

```bash
curl -i http://localhost:3000/search \
  -H 'Content-Type: application/json' \
  -d '{
    "area": "日本橋駅",
    "people": 4,
    "budget": "up_to_5000",
    "allYouCanDrink": true,
    "beerRequest": true,
    "moodTags": ["calm"]
  }'
```

`station_selection_required` なら、返された `threadId` と、住所を見て選んだ `interrupt.candidates[].id` を使う。候補の配列位置で駅を決めない。`MemorySaver` はプロセス内で状態を保持するため、再開までサーバーを再起動しない。`complete` なら再開は不要。

### 2. 駅を選んで再開する

次の2つの仮値を今回の応答の値に置き換える。

```bash
curl -i http://localhost:3000/search/resume \
  -H 'Content-Type: application/json' \
  -d '{
    "threadId": "<検索開始時のthreadId>",
    "stationId": "<選んだ候補のid>"
  }'
```

## フロント実装で使う応答の読み方

以下は現行コードをもとにした画面遷移案。今回実測したのは駅選択と再開後の完了のみ。

| 応答 | 画面の動き |
| --- | --- |
| `station_selection_required` | 条件と `threadId` を保持し、候補の `name` と `address` を並べる。選択後は再開APIを呼ぶ |
| `complete` | JSON本文の **`places.places`** を一覧にする。店名は各要素の `displayName.text`。空配列なら該当なしを表示 |
| `not_found` | 駅名や地域の入力を見直せるようにする |
| HTTP 400 / 409 | 400は入力や選択を確認。409は再開できないので条件を残して再検索を案内 |
| 通信失敗・HTTP 500 | 検索失敗を表示。本文がJSONとは限らないため、HTTPステータスも確認する |

完了時のJSON構造を示す架空の例。外側の `places` はオブジェクト、その中の `places` が配列。現行の完了応答には駅情報がないため、選択した駅を表示する場合は画面側で選択内容を保持する。

```json
{
  "status": "complete",
  "places": {
    "places": [
      { "id": "sample-1", "displayName": { "text": "架空の居酒屋", "languageCode": "ja" } }
    ]
  }
}
```

## 次回の確認項目

- [ ] 駅候補が1件のとき、駅選択を経由せずに一覧を表示できる。
- [ ] 両検索のHTTPステータスを個別に確認し、APIエラーと正常な0件を区別できる。今回の最終応答だけでは両検索の成功は判定できない。
- [ ] DBで対象の `UserRequest.stationPlaceId` と選択した駅を照合し、同じ `userRequestId` の `PlaceAPIResult` が応答の店舗IDと一致する。今回はDBの行を直接照合していない。
- [ ] [設計書](design.md) の構成に沿い、React + Vite の画面から Go API 経由で同じ流れを確認する。

関連資料は [Nodeごとのテスト計画](node-tests.md) と [LangGraphの構成](langgraph-nodes.md) を参照。
