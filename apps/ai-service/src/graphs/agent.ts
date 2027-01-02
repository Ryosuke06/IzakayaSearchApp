import { END, MemorySaver, START, StateGraph } from "@langchain/langgraph";
import { IzakayaAgentSchema, UserRequestSchema } from "./state/nodeState.js";
import { UserRequestNode } from "./nodes/UserRequestNode.js";
import { FetchStationNode } from "./nodes/FetchStationNode.js";
import { SelectStationNode } from "./nodes/SelectStationNode.js";
import { FetchPlaceAPINode } from "./nodes/FetchPlaceAPINode.js";
import { FetchNearbySearchNode } from "./nodes/FetchNearbySearchNode.js";
import { MergeCandidateNode } from "./nodes/MergeCandidatesNode.js";
import { EvaluateCandidateNode } from "./nodes/EvaluateCandidatesNode.js";
import { SortCandidatesNode } from "./nodes/SortCandidatesNode.js";
import { SaveResultsNode } from "./nodes/SaveResultsNode.js";

export const graph = new StateGraph(IzakayaAgentSchema)
  .addNode("UserRequestNode", UserRequestNode)
  .addNode("FetchStationNode", FetchStationNode)
  .addNode("SelectStationNode", SelectStationNode)
  .addNode("FetchPlaceAPINode", FetchPlaceAPINode)
  .addNode("FetchNearbySearchNode", FetchNearbySearchNode)
  .addNode("MergeCandidatesNode", MergeCandidateNode)
  .addNode("EvaluateCandidatesNode", EvaluateCandidateNode)
  .addNode("SortCandidatesNode", SortCandidatesNode)
  .addNode("SaveResultsNode", SaveResultsNode)
  .addEdge(START, "UserRequestNode")
  .addEdge("UserRequestNode", "FetchStationNode")
  .addEdge("FetchStationNode", "SelectStationNode")
  .addEdge("SelectStationNode", "FetchPlaceAPINode")
  .addEdge("SelectStationNode", "FetchNearbySearchNode")
  .addEdge(
    ["FetchPlaceAPINode", "FetchNearbySearchNode"],
    "MergeCandidatesNode",
  )

  // .addEdge("FetchPlaceAPINode", "MergeCandidatesNode")
  // .addEdge("FetchNearbySearchNode", "MergeCandidatesNode")
  .addEdge("MergeCandidatesNode", "EvaluateCandidatesNode")
  .addEdge("EvaluateCandidatesNode", "SortCandidatesNode")
  .addEdge("SortCandidatesNode", "SaveResultsNode")
  .addEdge("SaveResultsNode", END)
  .compile({ checkpointer: new MemorySaver() });
