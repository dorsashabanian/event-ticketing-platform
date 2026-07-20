import { Router, Request, Response } from "express";
import { ReservationService } from "../services/ReservationService";
import { SeatUnavailableError, ReservationNotFoundError } from "../domain/types";

export function reservationRoutes(reservationService: ReservationService): Router {
  const router = Router();

  // POST /events/:eventId/reservations  { userId, seatIds }
  router.post("/events/:eventId/reservations", async (req: Request, res: Response) => {
    const { eventId } = req.params;
    const { userId, seatIds } = req.body as { userId: string; seatIds: string[] };

    if (!userId || !Array.isArray(seatIds) || seatIds.length === 0) {
      return res.status(400).json({ error: "userId and non-empty seatIds[] are required" });
    }

    try {
      const reservation = await reservationService.createReservation(userId, eventId, seatIds);
      return res.status(201).json(reservation);
    } catch (err) {
      if (err instanceof SeatUnavailableError) {
        // 409 Conflict: another buyer won the race for this seat.
        return res.status(409).json({ error: err.message, seatId: err.seatId });
      }
      return res.status(500).json({ error: "internal_error" });
    }
  });

  router.get("/reservations/:id", async (req: Request, res: Response) => {
    try {
      const reservation = await reservationService.getReservation(req.params.id);
      return res.json(reservation);
    } catch (err) {
      if (err instanceof ReservationNotFoundError) {
        return res.status(404).json({ error: err.message });
      }
      return res.status(500).json({ error: "internal_error" });
    }
  });

  // Called by the Billing Saga after a successful payment charge.
  router.post("/reservations/:id/confirm", async (req: Request, res: Response) => {
    try {
      const reservation = await reservationService.confirmReservation(req.params.id);
      return res.json(reservation);
    } catch (err) {
      if (err instanceof ReservationNotFoundError) {
        return res.status(404).json({ error: err.message });
      }
      return res.status(500).json({ error: "internal_error" });
    }
  });

  router.post("/reservations/:id/cancel", async (req: Request, res: Response) => {
    try {
      const reservation = await reservationService.cancelReservation(req.params.id, "CANCELLED");
      return res.json(reservation);
    } catch (err) {
      if (err instanceof ReservationNotFoundError) {
        return res.status(404).json({ error: err.message });
      }
      return res.status(500).json({ error: "internal_error" });
    }
  });

  return router;
}
