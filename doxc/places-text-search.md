# Google Places Text Search の取得項目と料金管理

2026-12-20 採用方針。[本番フロー](langgraph-nodes.md) の `fetchCandidates` が実行する。API 呼び出しと課金制御は未実装。

## 検索リクエスト

`POST https://places.googleapis.com/v1/places:searchText` に、検証済みの `searchPlan.topic` を半角空白で連結して送る。空なら検索しない。初期版は1検索につき1リクエストとし、単語別の再検索や次ページの自動取得は行わない。

~~~json
{
  "textQuery": "新宿駅 居酒屋 飲み放題 個室 落ち着いた雰囲気",
  "languageCode": "ja",
  "regionCode": "JP"
}
~~~

### X-Goog-FieldMask

以下の20項目をカンマ区切りで指定する。`*` は使用しない。

~~~text
places.id,places.displayName,places.formattedAddress,places.googleMapsUri,places.businessStatus,places.primaryType,places.types,places.location,places.attributions,places.rating,places.userRatingCount,places.priceRange,places.priceLevel,places.currentOpeningHours,places.websiteUri,places.servesBeer,places.servesDinner,places.goodForGroups,places.reservable,places.dineIn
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

指定しても値が返らない場合がある。真偽値は `true`、`false`、欠落の3状態を区別し、欠落を「なし」に変換しない。飲み放題・個室・雰囲気は[設計書の表示方針](design.md)に従う。店舗情報は Gemini に渡さず、店舗由来の DB 保存項目は対象の Place ID に限る。

## 開発中の利用上限

今回のマスクは `servesBeer` などを含むため、リクエスト全体に Text Search Enterprise + Atmosphere が適用される。2026-12-20 に確認した[標準料金表](https://developers.google.com/maps/billing-and-pricing/pricing)では月間1,000リクエストまで無料、超過後の最初の従量単価は1,000件あたり40米ドル。Gemini の料金は別途発生し得る。

- 通常の開発には[モック](node-tests.md)を使い、実 API は疎通と項目の確認に絞る。
- 無料枠は自動停止の設定ではない。実 API の利用前に同じ請求先での対象 SKU の利用量を確認する。再試行も見込み、無料枠を超えそうなら実 API の検証を止める。
- 利用者が増えたら、必要な表示項目と無料枠を比較してマスクを見直す。同じ料金区分の項目が残る間は、項目数だけ減らしても単価は下がらない。

フィールドを変更するときは [Text Search の項目一覧](https://developers.google.com/maps/documentation/places/web-service/text-search) と [FieldMask の課金ルール](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing) を再確認する。
