import { Command, type GraphNode } from "@langchain/langgraph";
import {
  IzakayaAgentSchema,
  PlaceAPIResultSchema,
} from "../state/nodeState.js";

const searchPlaces = async (request: string) => {
  const placeAPI = "https://places.googleapis.com/v1/places:searchText";
  const googleApiKey = process.env.googleCloudApiKey;
  const fieldMask = [
    "places.id",
    "places.displayName",
    "places.formattedAddress",
    "places.googleMapsUri",
    "places.businessStatus",
    "places.primaryType",
    "places.types",
    "places.location",
    "places.attributions",
    "places.rating",
    "places.userRatingCount",
    "places.priceRange",
    "places.priceLevel",
    "places.currentOpeningHours",
    "places.websiteUri",
    "places.servesBeer",
    "places.servesDinner",
    "places.goodForGroups",
    "places.reservable",
    "places.dineIn",
    "places.reviewSummary",
  ].join(",");
  const MaX_PLACE_RESULTS = 10;

  if (!googleApiKey) {
    throw new Error("googleApiKeyが設定されていません");
  }

  const searchPlacesResult = await fetch(placeAPI, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": googleApiKey,
      "X-Goog-FieldMask": fieldMask,
    },
    body: JSON.stringify({
      textQuery: request,
      languageCode: "ja",
      regionCode: "JP",
      pageSize: MaX_PLACE_RESULTS,
    }),
  });

  const result = searchPlacesResult.json();

  return result;
};

export const FetchPlaceAPINode: GraphNode<typeof IzakayaAgentSchema> = async (
  state,
) => {
  const placeAPIRequest = state.placeAPIRequest;
  if (!placeAPIRequest) {
    throw new Error("plcaeAPIRequestがFeatchNodeに届いていなかった");
  }

  const placeApiResult = await searchPlaces(placeAPIRequest.topic.toString());
  if (placeApiResult === undefined) {
    throw new Error("placeApiResultがFetchNodeで作成されてなかったです");
  }

  const result = PlaceAPIResultSchema.parse(placeApiResult);
  return new Command({
    update: { placeAPIResult: result },
  });
};
