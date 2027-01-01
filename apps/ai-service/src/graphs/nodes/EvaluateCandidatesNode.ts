import { Command, type GraphNode } from "@langchain/langgraph";
import type { IzakayaAgentSchema } from "../state/nodeState.js";

export const EvaluateCandidateNode: GraphNode<typeof IzakayaAgentSchema> = (
  state,
) => {
  const SCORE_WEIGHT = {
    bothSearch: 25,
    distance: 25,
    textSearch: 20,
    budget: 15,
    beer: 10,
  };

  const budgetMap = {
    up_to_3000: 3000,
    up_to_5000: 5000,
    up_to_8000: 8000,
    unspecified: null,
  };

  const budget = budgetMap[state.userRequest.budget];
  const requestBeer = state.userRequest.beerRequest;

  const commonEvaluations =
    state.mergePlaceCandidate?.commonCandidates.map((place) => {
      let score = 0;
      score += SCORE_WEIGHT.bothSearch;
      score += SCORE_WEIGHT.distance;

      const endPrice = Number(place.priceRange?.endPrice?.units);

      if (budget !== null && endPrice === budget) {
        score += SCORE_WEIGHT.budget;
      }

      if (place.servesBeer && requestBeer) {
        score += SCORE_WEIGHT.beer;
      }

      return {
        placeId: place.id,
        score: score,
      };
    }) ?? [];

  const textEvaluations =
    state.mergePlaceCandidate?.onlyTextPlaces.map((place) => {
      let score = 0;
      score += SCORE_WEIGHT.textSearch;

      const endPrice = Number(place.priceRange?.endPrice?.units);

      if (budget !== null && endPrice === budget) {
        score += SCORE_WEIGHT.budget;
      }

      if (place.servesBeer && requestBeer) {
        score += SCORE_WEIGHT.beer;
      }

      return {
        placeId: place.id,
        score: score,
      };
    }) ?? [];

  const nearEvaluations =
    state.mergePlaceCandidate?.onlyNearbyPlaces.map((place) => {
      let score = 0;
      score = SCORE_WEIGHT.distance;

      const endPrice = Number(place.priceRange?.endPrice?.units);

      if (budget !== null && endPrice === budget) {
        score += SCORE_WEIGHT.budget;
      }

      if (place.servesBeer && requestBeer) {
        score += SCORE_WEIGHT.beer;
      }

      return {
        placeId: place.id,
        score: score,
      };
    }) ?? [];

  const evaluation = [];
  evaluation.push(...commonEvaluations, ...textEvaluations, ...nearEvaluations);

  return new Command({
    update: { evaluationCandidate: { places: evaluation } },
  });
};
