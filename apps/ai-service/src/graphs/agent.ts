import { END, MemorySaver, START, StateGraph } from "@langchain/langgraph";
import { IzakayaAgentSchema, UserRequestSchema } from "./state/nodeState.js";
import { UserRequestNode } from "./nodes/UserRequestNode.js";
import { FetchStationNode } from "./nodes/FetchStationNode.js";
import { SelectStationNode } from "./nodes/SelectStationNode.js";

export const graph = new StateGraph(IzakayaAgentSchema)
  .addNode("FetchStationNode", FetchStationNode)
  .addNode("SelectStationNode", SelectStationNode)
  .addEdge(START, "FetchStationNode")
  .addEdge("FetchStationNode", "SelectStationNode")
  .addEdge("SelectStationNode", END)
  .compile({ checkpointer: new MemorySaver() });
