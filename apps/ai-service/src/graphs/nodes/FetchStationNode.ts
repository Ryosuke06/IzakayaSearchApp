import { Command, type GraphNode } from "@langchain/langgraph";
import { type IzakayaAgentSchema } from "../state/nodeState.js";
import { FetchStationResultSchema } from "../state/placeApiState.js";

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
  const area = state.userRequest.area;

  if (!area) {
    throw new Error("placeAPIRequestがFetchStationNodeに届いてなかった");
  }

  const placeAPIResult = await searchPlaces(area); //TODO: ここの書き方注意
  if (placeAPIResult === undefined) {
    throw new Error("FetchStationNodeでPlaceAPIが作成できてな買った");
  }

  const FetchStations = FetchStationResultSchema.parse(placeAPIResult);

  return new Command({
    update: { stationCandidate: FetchStations },
  });
};
