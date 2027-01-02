import type { GraphNode } from "@langchain/langgraph";
import type { IzakayaAgentSchema } from "../state/nodeState";
import { db } from "../../prisma/db";

export const SaveResultsNode: GraphNode<typeof IzakayaAgentSchema> = async (
  state,
) => {
  const sortCandidate = state.sortCandidate;
  const userRequest = state.userRequest;
  const stationResult = state.stationResult;

  if (!sortCandidate || !userRequest || !stationResult) {
    throw new Error("SaveResultNodeに検索結果やユーザーリクエストが届いてない");
  }

  await db.orm.public.UserRequest.create({
    area: userRequest.area,
    stationPlaceId: stationResult.id,
    people: userRequest.people,
    budget: userRequest.budget,
    allYouCanDrink: userRequest.allYouCanDrink,
    beerRequest: userRequest.beerRequest,
    moodTags: userRequest.moodTags,
    preferences: userRequest.preferences,

    placeAPIResults: (results) =>
      results.create(
        sortCandidate.places.map((place) => ({
          placeId: place.id,
        })),
      ),
  });

  return {};
};
