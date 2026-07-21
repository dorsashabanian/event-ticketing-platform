import express from "express";
import { createServer } from "http";
import Redis from "ioredis";
import { RedisLockService } from "./lock/RedisLockService";
import { InMemoryReservationRepository } from "./repositories/InMemoryReservationRepository";
import { ReservationService } from "./services/ReservationService";
import { reservationRoutes } from "./routes/reservationRoutes";
import { StatusBroadcaster } from "./realtime/StatusBroadcaster";
import { attachStatusWebSocketServer } from "./realtime/wsServer";

const PORT = process.env.PORT ? Number(process.env.PORT) : 3001;
const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
const SWEEP_INTERVAL_MS = 60_000; // background TTL-sync sweeper, see ReservationService.sweepExpiredReservations

async function main() {
  const redis = new Redis(REDIS_URL);

  const lockService = new RedisLockService(redis);
  const repository = new InMemoryReservationRepository(); // swap for a Postgres repo in production
  const broadcaster = new StatusBroadcaster();
  const reservationService = new ReservationService(lockService, repository, undefined, broadcaster);

  const app = express();
  app.use(express.json());
  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.use(reservationRoutes(reservationService));

  setInterval(() => {
    reservationService.sweepExpiredReservations().catch((err) => {
      console.error("sweep failed", err);
    });
  }, SWEEP_INTERVAL_MS);

  // http.Server wraps the Express app so the WebSocket upgrade handshake
  // (real-time status updates, ws://.../ws/reservations) can share the same port.
  const httpServer = createServer(app);
  attachStatusWebSocketServer(httpServer, broadcaster);

  httpServer.listen(PORT, () => {
    console.log(`Reservation Engine listening on :${PORT} (HTTP + WebSocket)`);
  });
}

main().catch((err) => {
  console.error("failed to start Reservation Engine", err);
  process.exit(1);
});
