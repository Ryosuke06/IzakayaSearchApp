import { StateSchema } from "@langchain/langgraph";
import { z } from "zod";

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

// PlaceAPIからの答え
export const PlaceAPIResultSchema = z.object({
  places: z.array(
    z.object({
      id: z.string().min(1),

      displayName: z.object({
        text: z.string().min(1),
        languageCode: z.string().optional(),
      }),
      websiteUri: z.string().optional(),

      formattedAddress: z.string().optional(),
      googleMapsUri: z.string().optional(),
      businessStatus: z.string().optional(),
      primaryType: z.string().optional(),
      types: z.array(z.string()).optional(),

      location: z
        .object({
          latitude: z.number(),
          longitude: z.number(),
        })
        .optional(),

      rating: z.number().optional(),
      userRatingCount: z.number().optional(),

      priceLevel: z.string().optional(),

      priceRange: z
        .object({
          startPrice: z
            .object({
              currencyCode: z.string(),
              units: z.string(),
            })
            .optional(),

          endPrice: z
            .object({
              currencyCode: z.string(),
              units: z.string(),
            })
            .optional(),
        })
        .optional(),

      servesBeer: z.boolean().optional(),
      servesDinner: z.boolean().optional(),
      goodForGroups: z.boolean().optional(),
      reservable: z.boolean().optional(),
      dineIn: z.boolean().optional(),
    }),
  ),
});

export type PlaceAPIResult = z.infer<typeof PlaceAPIResultSchema>;

//グラフ全体の状態を定義
export const IzakayaAgentSchema = new StateSchema({
  userRequest: UserRequestSchema,
  placeAPIRequest: PlaceAPIRequestSchema.optional(),
  placeAPIResult: PlaceAPIResultSchema.optional(),
});
