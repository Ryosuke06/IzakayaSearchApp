import { StateSchema } from "@langchain/langgraph";
import { z } from "zod";
import {
  FetchStationResultSchema,
  FetchStationSchema,
  PlaceSchema,
} from "./PlaceAPIState.js";

export const UserRequestSchema = z.object({
  area: z.string(),
  people: z.number(),
  budget: z.enum(["up_to_3000", "up_to_5000", "up_to_8000", "unspecified"]),
  allYouCanDrink: z.boolean().default(false),
  beerRequest: z.boolean().default(false),
  moodTags: z.array(
    z.enum(["waiwai", "calm", "date", "colleagues", "with_boss", "sole"]),
  ),
  preferences: z.string().optional(),
});

export type UserRequest = z.infer<typeof UserRequestSchema>;

export const PlaceAPIRequestSchema = z.object({
  topic: z.array(z.string()),
});

export type PlaceAPIRequest = z.infer<typeof PlaceAPIRequestSchema>;

// PlaceAPIからの答え(詳細はPlaceAPI.tsを見てください)
export const PlaceAPIResultSchema = z.object({
  places: z.array(PlaceSchema).max(10).default([]),
});

export type PlaceAPIResult = z.infer<typeof PlaceAPIResultSchema>;

// Evaluationの定義
const EvaluationSchema = z.enum(["matched", "unmatched", "unknown"]);

const ConditionEvaluateSchema = z.object({
  status: EvaluationSchema,
  reason: z.string(),
});

export const EvaluationCandidateResultSchema = z.array(
  z.object({
    placeId: z.string().min(1),
    budget: ConditionEvaluateSchema,
    beer: ConditionEvaluateSchema,
    allYouCanDrink: ConditionEvaluateSchema,
    mood: ConditionEvaluateSchema,
  }),
);

export type EvaluationCandidateResult = z.infer<
  typeof EvaluationCandidateResultSchema
>;

export const MergeCandidateSchema = z.object({
  commonCandidates: z.array(PlaceSchema),
  onlyTextPlaces: z.array(PlaceSchema),
  onlyNearbyPlaces: z.array(PlaceSchema),
});

export type MergeCandidate = z.infer<typeof MergeCandidateSchema>;

export const EvaluateCandidatePlaceSchema = z.object({
  places: z.array(
    z.object({
      placeId: z.string(),
      score: z.number(),
    }),
  ),
});

export type EvaluateCandidatePlace = z.infer<
  typeof EvaluateCandidatePlaceSchema
>;

//グラフ全体の状態を定義
export const IzakayaAgentSchema = new StateSchema({
  userRequest: UserRequestSchema,
  stationCandidate: FetchStationResultSchema.optional(),
  stationResult: FetchStationSchema.optional(),
  placeAPIRequest: PlaceAPIRequestSchema.optional(),
  placeAPIResult: PlaceAPIResultSchema.optional(),
  nearbySearchResult: PlaceAPIResultSchema.optional(),
  mergePlaceCandidate: MergeCandidateSchema.optional(),
  evaluationCandidate: EvaluateCandidatePlaceSchema.optional(),
  sortCandidate: PlaceAPIResultSchema.optional(),
});
