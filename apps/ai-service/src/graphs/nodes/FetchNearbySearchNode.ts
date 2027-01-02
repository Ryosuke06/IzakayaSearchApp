import { Command, type GraphNode } from "@langchain/langgraph";
import {
  IzakayaAgentSchema,
  PlaceAPIResultSchema,
} from "../state/nodeState.js";
import type { Location } from "../state/placeApiState.js";

const nearbySearchPlaces = async (request: Location) => {
  const placeAPI = "https://places.googleapis.com/v1/places:searchNearby";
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
  const Search_Radius = 500.0;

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
      includedTypes: ["japanese_izakaya_restaurant"],
      languageCode: "ja",
      regionCode: "JP",
      maxResultCount: MaX_PLACE_RESULTS,
      locationRestriction: {
        circle: {
          center: request,
          radius: Search_Radius,
        },
      },
    }),
  });

  return searchPlacesResult.json();
};

export const FetchNearbySearchNode: GraphNode<
  typeof IzakayaAgentSchema
> = async (state) => {
  const stationResult = state.stationResult;

  if (!stationResult) {
    throw new Error("FetchStationNodeのLocationが渡ってきて無かった");
  }

  const NearbySearchResult = await nearbySearchPlaces(stationResult.location);

  if (NearbySearchResult === undefined) {
    throw new Error(
      "nearbySearchPlacesがFetchNearbySearchNodeで作成されなかった",
    );
  }

  const result = PlaceAPIResultSchema.parse(NearbySearchResult);

  return new Command({
    update: { nearbySearchResult: result },
  });
};
