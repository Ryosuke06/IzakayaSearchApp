import { Command, type GraphNode } from "@langchain/langgraph";
import type { IzakayaAgentSchema } from "../state/nodeState.js";
import type { Place } from "../state/placeApiState.js";

export const SortCandidatesNode: GraphNode<typeof IzakayaAgentSchema> = async (
  state,
) => {
  const evaluationCandidates = state.evaluationCandidate?.places;
  if (!evaluationCandidates) {
    throw new Error("SortCandidatesNodeに候補が渡ってきていない");
  }

  const sortCandidates = evaluationCandidates
    .toSorted((a, b) => b.score - a.score)
    .slice(0, 10);

  //TODO:ここで、PostgresDBに保存する方法はどうなんだろう

  const candidates: Place[] = [];
  const commonEvaluations = state.mergePlaceCandidate?.commonCandidates;
  const textEvaluations = state.mergePlaceCandidate?.onlyTextPlaces;
  const nearEvaluations = state.mergePlaceCandidate?.onlyNearbyPlaces;

  if (!commonEvaluations || !textEvaluations || !nearEvaluations) {
    throw new Error("SortCandidatesNodeにstateがわかってきていない");
  }
  candidates.push(...commonEvaluations, ...textEvaluations, ...nearEvaluations);

  const adjustCandidates = sortCandidates.map((place) => {
    const matchedPlace = candidates.find((otherPlace) => {
      return otherPlace.id === place.placeId;
    });
    if (!matchedPlace) {
      throw new Error("該当する店舗が見つかりません");
    }
    return matchedPlace;
  });

  return new Command({
    update: { sortCandidate: { places: adjustCandidates } },
  });
};
