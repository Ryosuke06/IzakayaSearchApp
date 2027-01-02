import { Hono } from "hono";
import { UserRequestSchema } from "./graphs/state/nodeState.js";
import { v4 as uuidv4 } from "uuid";
import { graph } from "./graphs/agent.js";
import z from "zod";
import type { FetchStation } from "./graphs/state/placeApiState.js";
import { Command } from "@langchain/langgraph";

const app = new Hono();

app.get("/", (c) => {
  return c.text("Hello Hono!");
});

app.post("/search", async (c) => {
  const body = await c.req.json();

  const parsed = UserRequestSchema.safeParse(body);

  if (!parsed.success) {
    return c.json(
      {
        message: "無効なリクエスト",
      },
      400,
    );
  }

  const threadId = uuidv4();

  const config = {
    configurable: {
      thread_id: threadId,
    },
  };

  const result = await graph.invoke(
    {
      userRequest: parsed.data,
    },
    config,
  );

  console.log(result.__interrupt__);
  const pending = result.__interrupt__?.[0];

  if (pending) {
    return c.json({
      status: "station_selection_required",
      threadId: threadId,
      interrupt: pending.value,
    });
  }

  if (!result.sortCandidate) {
    return c.json({
      status: "not_found",
    });
  }

  return c.json({
    status: "complete",
    places: (await result).sortCandidate,
  });
});

const ResumeRequestSchema = z.object({
  threadId: z.string().uuid(),
  stationId: z.string().min(1),
});

app.post("search/resume", async (c) => {
  const body = await c.req.json();

  const parsed = ResumeRequestSchema.safeParse(body);

  if (!parsed.success) {
    return c.json(
      {
        message: "無効なリクエスト",
      },
      400,
    );
  }

  const { threadId, stationId } = parsed.data;

  const config = {
    configurable: {
      thread_id: threadId,
    },
  };

  const snapshot = await graph.getState(config);

  if (!snapshot.next.includes("SelectStationNode")) {
    return c.json(
      {
        message: "再開可能なNodeがありません",
      },
      409,
    );
  }

  const stations: FetchStation[] =
    snapshot.values.stationCandidate?.places ?? [];

  const existenceStation: boolean = stations.some((station: FetchStation) => {
    return station.id === stationId;
  });

  if (!existenceStation) {
    return c.json({ message: "候補に存在しない駅名です" }, 400);
  }

  const result = await graph.invoke(new Command({ resume: stationId }), config);

  return c.json({
    status: "complete",
    places: result.sortCandidate,
  });
});

export default app;
