import { Command, type GraphNode } from "@langchain/langgraph";
import {
  FetchStationSchema,
  PlaceAPIResultSchema,
  type IzakayaAgentSchema,
} from "../state/nodeState.js";

const searchPlaces = async (request: string) => {
  const placeAPI = "https://places.googleapis.com/v1/places:searchText";
  const googleApiKey = process.env.googleCloudApiKey;
  const fieldMask = [
    "places.id",
    "places.displayName",
    "places.formattedAddress",
    "places.location",
    "places.types",
  ].join(",");
  if (!googleApiKey) {
    throw new Error("googleApiKeyが設定されていません");
  }

  const searchPlacesResult = await fetch(placeAPI, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-API-Key": googleApiKey,
      "X-Goog-FieldMask": fieldMask,
    },
    body: JSON.stringify({
      textQuery: request,
      languageCode: "ja",
      regionCode: "JP",
    }),
  });

  const result = searchPlacesResult.json();
  return result;
};

export const FetchStationNode: GraphNode<typeof IzakayaAgentSchema> = async (
  state,
) => {
  const placeAPIRequest = state.userRequest.area;

  if (!placeAPIRequest) {
    throw new Error("placeAPIRequestがFetchStationNodeに届いてなかった");
  }

  const placeAPIResult = await searchPlaces(placeAPIRequest.toString()); //TODO: ここの書き方注意
  if (placeAPIRequest === undefined) {
    throw new Error("FetchStationNodeでPlaceAPIが作成できてな買った");
  }

  // TODO: ここで候補が1つ以上出てきた場合はユーザーに選択させるようにする
  const result = FetchStationSchema.parse(placeAPIResult);

  return new Command({
    update: { stationResult: result },
  });
};
