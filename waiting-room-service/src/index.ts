import express from "express";
import { WaitingRoomService } from "./WaitingRoomService";

export function buildApp(service: WaitingRoomService) {
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  app.post("/events/:eventId/waiting-room/join", (req, res) => {
    const { userId } = req.body ?? {};
    if (!userId) return res.status(400).json({ error: "userId is required" });
    const { queueId } = service.enqueue(req.params.eventId, userId);
    const status = service.getStatus(req.params.eventId, queueId);
    return res.status(202).json({ queueId, ...status });
  });

  app.get("/events/:eventId/waiting-room/stats", (req, res) => {
    return res.json(service.getStats(req.params.eventId));
  });

  app.get("/events/:eventId/waiting-room/:queueId", (req, res) => {
    const status = service.getStatus(req.params.eventId, req.params.queueId);
    return res.json(status);
  });

  app.post("/events/:eventId/waiting-room/:queueId/release", (req, res) => {
    service.release(req.params.eventId, req.params.queueId);
    return res.status(204).send();
  });

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT ? Number(process.env.PORT) : 3006;
  const ROOM_CAPACITY = process.env.ROOM_CAPACITY ? Number(process.env.ROOM_CAPACITY) : 500;
  const SESSION_TTL_MS = process.env.SESSION_TTL_MS ? Number(process.env.SESSION_TTL_MS) : 5 * 60 * 1000;

  const service = new WaitingRoomService(ROOM_CAPACITY, SESSION_TTL_MS);
  buildApp(service).listen(PORT, () => console.log(`Waiting Room Service listening on :${PORT}`));
}
