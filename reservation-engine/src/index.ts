import express from "express";
import Redis from "ioredis";
import { RedisLockService } from "./lock/RedisLockService";
import { InMemoryReservationRepository } from "./repositories/InMemoryReservationRepository";
import { ReservationService } from "./services/ReservationService";
import { reservationRoutes } from "./routes/reservationRoutes";

const PORT = process.env.PORT ? Number(process.env.PORT) : 3001;
const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
const SWEEP_INTERVAL_MS = 60_000; // background TTL-sync sweeper, see ReservationService.sweepExpiredReservations

async function main() {
  const redis = new Redis(REDIS_URL);

  const lockService = new RedisLockService(redis);
  const repository = new InMemoryReservationRepository(); // swap for a Postgres repo in production
  const reservationService = new ReservationService(lockService, repository);

  const app = express();
  app.use(express.json());
  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.use(reservationRoutes(reservationService));

  setInterval(() => {
    reservationService.sweepExpiredReservations().catch((err) => {
      console.error("sweep failed", err);
    });
  }, SWEEP_INTERVAL_MS);

  app.listen(PORT, () => {
    console.log(`Reservation Engine listening on :${PORT}`);
  });
}

main().catch((err) => {
  console.error("failed to start Reservation Engine", err);
  process.exit(1);
});
