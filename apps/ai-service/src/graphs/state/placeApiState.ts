import { z } from "zod";

// 多言語対応テキスト
export const LocalizedTextSchema = z.object({
  text: z.string().min(1),
  languageCode: z.string().optional(),
});

// 料金
const MoneySchema = z.object({
  currencyCode: z.string(),
  units: z.string().optional(),
  nanos: z.number().int().optional(),
});

// 価格帯
const PriceRangeSchema = z.object({
  startPrice: MoneySchema.optional(),
  endPrice: MoneySchema.optional(),
});

// 緯度・経度
export const LocationSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
});

export type Location = z.infer<typeof LocationSchema>;

// 営業時間（今回使用する項目）
const OpeningHoursSchema = z.object({
  openNow: z.boolean().optional(),
  weekdayDescriptions: z.array(z.string()).optional(),
  nextOpenTime: z.string().optional(),
  nextCloseTime: z.string().optional(),
});

// 情報提供元
const AttributionSchema = z.object({
  provider: z.string().optional(),
  providerUri: z.string().optional(),
});

// Geminiによる口コミの要約
const ReviewSummarySchema = z.object({
  text: LocalizedTextSchema,
  flagContentUri: z.string(),
  disclosureText: LocalizedTextSchema,
  reviewsUri: z.string(),
});

// 検索する駅は一つなので絞ったらこうなる
export const FetchStationSchema = z.object({
  id: z.string().min(1),
  types: z.array(z.string()),
  formattedAddress: z.string(),
  location: LocationSchema,
  displayName: LocalizedTextSchema,
});

export type FetchStation = z.infer<typeof FetchStationSchema>;

// FetchStationで駅の情報を返す
export const FetchStationResultSchema = z.object({
  places: z.array(FetchStationSchema),
});

export type FetchStationResult = z.infer<typeof FetchStationResultSchema>;

// 1店舗分の情報
export const PlaceSchema = z.object({
  // 基本情報
  id: z.string().min(1),
  displayName: LocalizedTextSchema,

  // 住所・位置情報
  formattedAddress: z.string().optional(),
  location: LocationSchema.optional(),

  // 外部リンク
  googleMapsUri: z.string().optional(),
  websiteUri: z.string().optional(),

  // 店舗の種類
  primaryType: z.string().optional(),
  types: z.array(z.string()).optional(),

  // 営業状態・営業時間
  businessStatus: z.string().optional(),
  currentOpeningHours: OpeningHoursSchema.optional(),

  // 評価・口コミ件数
  rating: z.number().min(0).max(5).optional(),
  userRatingCount: z.number().int().nonnegative().optional(),

  // 価格情報
  priceLevel: z.string().optional(),
  priceRange: PriceRangeSchema.optional(),

  // 店舗の特徴
  servesBeer: z.boolean().optional(),
  servesDinner: z.boolean().optional(),
  goodForGroups: z.boolean().optional(),
  reservable: z.boolean().optional(),
  dineIn: z.boolean().optional(),

  // Geminiによる口コミの要約
  reviewSummary: ReviewSummarySchema.optional(),

  // 情報提供元
  attributions: z.array(AttributionSchema).optional(),
});

// 型定義
export type Place = z.infer<typeof PlaceSchema>;
