import { Command, interrupt, type GraphNode } from "@langchain/langgraph";
import type { IzakayaAgentSchema } from "../state/nodeState.js";
import z from "zod";

export const SelectStationNode: GraphNode<typeof IzakayaAgentSchema> = async (
  state,
) => {
  const stations = state.stationCandidate;

  if (!stations) {
    throw new Error("駅の候補が渡されていません");
  }

  if (stations.places.length === 1) {
    return new Command({
      update: { stationResult: stations.places[0] },
    });
  }

  const selectStationId: unknown = interrupt(
    {
      question: "どの駅をおさがしですか？",
      candidates: stations.places.map((station) => {
        return {
          id: station.id,
          address: station.formattedAddress,
          name: station.displayName.text,
        };
      }),
    },
    { responseSchema: z.string().min(1) },
  );

  const selectStation = stations.places.find((station) => {
    return station.id === selectStationId;
  });

  if (!selectStation) {
    throw new Error("選択された駅が存在しない");
  }

  return new Command({
    update: { stationResult: selectStation },
  });
};
