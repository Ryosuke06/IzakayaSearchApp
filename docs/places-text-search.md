# Google Places API で駅を特定し、周辺の居酒屋を検索する

[設計書](design.md) の MVP では、駅の Text Search 後、2種類の店舗検索を並列実行する。各リクエストにはサーバー側で API キー、JSON の Content-Type、個別の `X-Goog-FieldMask` を設定する。

## 1. FetchStationNode — 駅の Text Search

`POST https://places.googleapis.com/v1/places:searchText`

フィールドマスク案は `places.id,places.displayName,places.formattedAddress,places.location,places.types`。

~~~json
{
  "textQuery": "東京都 新宿駅",
  "includedType": "train_station",
  "strictTypeFiltering": true,
  "languageCode": "ja",
  "regionCode": "JP"
}
~~~

[Text Search](https://developers.google.com/maps/documentation/places/web-service/text-search) で駅名と地域を照合する。駅種別は鉄道駅の例。地下鉄駅など別の分類は検証が必要。先頭を無条件に採用せず、同名駅が複数残る場合は地域や路線を確認する。該当なしや座標欠落の場合も店舗検索に進まない。

## 2. FetchTextSearchNode — 希望条件の Text Search

`POST https://places.googleapis.com/v1/places:searchText`

~~~json
{
  "textQuery": "居酒屋 静か 隠れ家 照明が暗め デート 飲み放題",
  "locationBias": {
    "circle": {
      "center": { "latitude": 35.6909, "longitude": 139.7003 },
      "radius": 500
    }
  },
  "rankPreference": "RELEVANCE",
  "pageSize": 10,
  "languageCode": "ja",
  "regionCode": "JP"
}
~~~

`textQuery` は [placeQuery](plan-search-prompt.md) を使う。駅名・地名は位置指定と競合し得るため店舗検索語に含めない。`locationBias` は駅周辺を優先する指定で、圏外の店舗も返り得る。結果は1ページだけ取得する。

## 3. FetchNearbySearchNode — 店舗の Nearby Search

`POST https://places.googleapis.com/v1/places:searchNearby`

~~~json
{
  "includedTypes": ["japanese_izakaya_restaurant"],
  "locationRestriction": {
    "circle": {
      "center": { "latitude": 35.6909, "longitude": 139.7003 },
      "radius": 500
    }
  },
  "rankPreference": "DISTANCE",
  "maxResultCount": 10,
  "languageCode": "ja",
  "regionCode": "JP"
}
~~~

- 座標は例。実際は `station.location` を `center` に、検証済みの `userRequest.radiusMeters` を `radius` に渡す。選択肢案は300・500・1000（m）。未指定時のみ500にする。
- [Nearby Search](https://developers.google.com/maps/documentation/places/web-service/nearby-search) の `maxResultCount` をコードで10に固定する。このリクエストでは `pageSize`、自由文の `textQuery`、追加ページ取得は使わない。0〜9件でも半径を広げない。
- [居酒屋タイプ](https://developers.google.com/maps/documentation/places/web-service/place-types) に分類されていない店は漏れる可能性がある。距離順は徒歩時間順を意味しない。
- HTTP 成功を確認してからレスポンスを検証する。成功時に `places` が欠けた場合は空配列、11件以上は検証エラーとして扱う。

## 4. 両店舗検索で共通の X-Goog-FieldMask

両検索の中心と半径は共通。Text Search のみの店舗も表示するため IDs Only は使わない。両方で以下の21項目をカンマ区切りで指定する。`*` は使用しない。

~~~text
places.id,places.displayName,places.formattedAddress,places.googleMapsUri,places.businessStatus,places.primaryType,places.types,places.location,places.attributions,places.rating,places.userRatingCount,places.priceRange,places.priceLevel,places.currentOpeningHours,places.websiteUri,places.servesBeer,places.servesDinner,places.goodForGroups,places.reservable,places.dineIn,places.reviewSummary
~~~

## レスポンスの扱い

| 用途 | 項目 | 表示・判定の注意点 |
| --- | --- | --- |
| 店舗の識別と表示 | `id`, `displayName.text` | 候補として扱うための必須項目案。店舗名には `displayName.text` を使う |
| 所在地とジャンル | `formattedAddress`, `location`, `primaryType`, `types` | 住所やジャンルを表示。座標だけで徒歩時間を断定しない |
| リンクと出典 | `googleMapsUri`, `websiteUri`, `attributions` | Google Maps の出典と必要な第三者帰属を表示する。利用者が店舗サイトで詳細を確認できるようにする |
| 予算と評価 | `priceRange`, `priceLevel`, `rating`, `userRatingCount` | 価格帯は目安。飲み放題込みの総額や予算内の利用を保証しない |
| 営業と利用形態 | `businessStatus`, `currentOpeningHours`, `servesDinner`, `dineIn` | 営業状態と現在営業中かを区別する |
| ビールと団体利用 | `servesBeer`, `goodForGroups`, `reservable` | ビール提供、グループ向き、予約対応を個別に示す。飲み放題の対象、指定人数の収容、空席は未確認 |

指定しても値が返らない場合がある。真偽値は `true`、`false`、欠落の3状態を区別し、欠落を「なし」に変換しない。飲み放題・個室・雰囲気は[設計書の表示方針](design.md)に従う。Places の応答は Gemini に渡さず、店舗由来の DB 保存項目は対象の Place ID に限る。

### クチコミの要約

`reviewSummary` は任意。ある場合は「クチコミの要約」の見出しで `text.text` の全文を読めるようにし、直下に `disclosureText.text` を変更せず表示する。[この要約について](https://support.google.com/local-listings/answer/9851099)、要約を報告（`flagContentUri`）、クチコミを見る（`reviewsUri`）の導線と、法令に基づく削除対象の報告案内を用意する。[Google の表示要件](https://developers.google.com/maps/documentation/places/web-service/policies?hl=ja)に従う。要約がない店舗も一覧に残す。

## 呼び出し回数と料金管理

通常は Gemini 1回と Places 3回（駅 Text、店舗 Text、店舗 Nearby 各1回）の合計4回。駅が未確定なら店舗検索2回は行わない。店舗の詳細を1店ずつ追加取得しない。[標準料金表](https://developers.google.com/maps/billing-and-pricing/pricing)と[課金ルール](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing)を各 SKU ごとに確認する。Gemini の費用も別に扱う。

- 通常の開発には[モック](node-tests.md)を使い、実 API は疎通と項目の確認に絞る。
- 無料枠は自動停止の設定ではない。実 API の利用前に同じ請求先での対象 SKU の利用量を確認する。再試行も見込み、無料枠を超えそうなら実 API の検証を止める。
- 利用者が増えたら、必要な表示項目と無料枠を比較してマスクを見直す。同じ料金区分の項目が残る間は、項目数だけ減らしても単価は下がらない。

## 月間検索数と費用の目安

2026-12-26 時点の MVP 設計に基づく概算。**アプリ全体で月900検索なら API 費用は約9円**。1検索で最大10店舗をまとめて取得するため、店舗数を掛ける必要はない。

| API | 通常の1検索 | 月間無料枠と試算単価 |
| --- | --- | --- |
| 駅の Text Search Pro | 1回 | 5,000回まで無料。超過分は1,000回あたり32米ドル |
| 店舗の Text Search Enterprise + Atmosphere | 1回 | 1,000回まで無料。超過分は1,000回あたり40米ドル |
| 店舗の Nearby Search Enterprise + Atmosphere | 1回 | 1,000回まで無料。超過分は1,000回あたり40米ドル |
| Gemini 2.5 Flash-Lite | 1回 | 無料枠を見込まず、100万トークンあたり入力0.10米ドル、出力0.40米ドル |

[Google Maps Platform 標準料金表](https://developers.google.com/maps/billing-and-pricing/pricing)と[Gemini API 標準料金表](https://ai.google.dev/gemini-api/docs/pricing)を参照。1米ドル150円、Gemini は1検索あたり入力500・出力50トークンと仮定。各 SKU の無料枠をほかの用途で消費していない場合の試算で、税、再試行、開発時の利用、サーバー・DB・認証・監視などの費用は含まない。

| 月間検索数 | 駅 Text（円） | 店舗 Text（円） | 店舗 Nearby（円） | Gemini（円） | 月額合計（円） |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 0 | 0 | 0 | 1 | 1 |
| 300 | 0 | 0 | 0 | 3 | 3 |
| 500 | 0 | 0 | 0 | 5 | 5 |
| 900 | 0 | 0 | 0 | 9 | 9 |
| 1,000 | 0 | 0 | 0 | 11 | 11 |
| 1,500 | 0 | 3,000 | 3,000 | 16 | 6,016 |
| 3,000 | 0 | 12,000 | 12,000 | 32 | 24,032 |
| 5,000 | 0 | 24,000 | 24,000 | 53 | 48,053 |
| 10,000 | 24,000 | 54,000 | 54,000 | 105 | 132,105 |

店舗検索の無料枠は SKU ごとに別々に適用する。月1,500検索なら両方の店舗検索でそれぞれ500回分、各3,000円が発生する。Gemini のトークン数は旧試算と同じ仮定で、自由記述の長さにより変動する。

表の範囲で月間検索数を N とすると、月額の計算式は `4.8 × max(N − 5000, 0) + 2 × 6 × max(N − 1000, 0) + 0.0105 × N` 円。円未満は月単位で四捨五入した。例えば招待者30人が各月30回検索すると計900回、Gemini は9.45円となる。900回を超える行は制限を設けない場合の比較用。

## 月間900回の検索制限案

**提案段階・未実装。** 招待者全員の検索を合算して月900回まで受け付ける。店舗検索2種類それぞれの無料枠1,000回との差100回ずつは開発や再試行のための余裕とする。1人1日10回、全体1日30回の日次制限は追加の選択肢とする。

1. Go API で認証と入力検証を済ませ、ai-service を呼ぶ前に全利用者共通の月次カウンターを確認する。並行リクエストでも上限を超えないよう、上限判定と加算を一度に行う。
2. 受け付けた検索を1回と数える。0件や駅未確定でも1回。半径を変えて再検索するとさらに1回。認証失敗・入力エラー・上限超過は加算しない。
3. 901回目以降は外部 API を呼ばず、HTTP 429 と次回利用可能日時を返す。月の区切りは毎月1日0時（日本時間）を案とし、請求側の集計期間とのずれに注意する。
4. 再試行や開発での呼び出しは、検索カウンターとは別に SKU ごとの実リクエスト数で監視する。再試行で二重に検索枠を消費させない。検索数の制限だけでは無料枠内の利用は保証できない。

[境界値と並行実行のテスト案](node-tests.md#月間検索制限のテスト案)も参照。
