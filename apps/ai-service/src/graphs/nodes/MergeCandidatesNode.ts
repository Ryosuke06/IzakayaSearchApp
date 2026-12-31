import { Command, type GraphNode } from "@langchain/langgraph";
import type { IzakayaAgentSchema } from "../state/nodeState.js";

export const MergeCandidateNode: GraphNode<typeof IzakayaAgentSchema> = async (
  state,
) => {
  const TextPlaces = state.placeAPIResult;
  const NearbySearchPlaces = state.NearbySearchResult;

  if (!TextPlaces || !NearbySearchPlaces) {
    throw new Error("TextPlaceAPIやNearbyPlaceAPIの候補がありませんでした");
  }

  const commonCandidates = TextPlaces.places.filter((place) => {
    return NearbySearchPlaces.places.some((otherPlace) => {
      return otherPlace.id === place.id;
    });
  });

  const onlyTextPlaces = TextPlaces.places.filter((place) => {
    return !commonCandidates.some((commonPlace) => {
      return commonPlace.id === place.id;
    });
  });

  const onlyNearbyPlaces = NearbySearchPlaces.places.filter((place) => {
    return !commonCandidates.some((commonPlace) => {
      return commonPlace.id === place.id;
    });
  });

  const candidates = {
    commonCandidates: commonCandidates,
    onlyTextPlaces: onlyTextPlaces,
    onlyNearbyPlaces: onlyNearbyPlaces,
  };

  return new Command({
    update: { MergePlaceCandidate: candidates },
  });
};
