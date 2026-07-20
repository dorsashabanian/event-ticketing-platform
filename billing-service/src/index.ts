import express from "express";
import { MockPaymentGateway } from "./MockPaymentGateway";
import { CheckoutSaga } from "./CheckoutSaga";
import { HttpReservationClient, HttpTicketClient, HttpNotificationClient } from "./clients";

export function buildApp(saga: CheckoutSaga) {
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  app.post("/checkout", async (req, res) => {
    const { reservationId, userId, eventId, amount, paymentToken } = req.body ?? {};
    if (!reservationId || !userId || !amount || !paymentToken) {
      return res.status(400).json({ error: "reservationId, userId, amount, paymentToken are required" });
    }
    const result = await saga.execute({ reservationId, userId, eventId, amount, paymentToken });
    const httpStatus = result.status === "CONFIRMED" ? 200 : 402; // 402 Payment Required
    return res.status(httpStatus).json(result);
  });

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT ? Number(process.env.PORT) : 3003;
  const RESERVATION_URL = process.env.RESERVATION_SERVICE_URL ?? "http://localhost:3001";
  const TICKET_URL = process.env.TICKET_SERVICE_URL ?? "http://localhost:3004";
  const NOTIFICATION_URL = process.env.NOTIFICATION_SERVICE_URL ?? "http://localhost:3005";

  const saga = new CheckoutSaga(
    new MockPaymentGateway(),
    new HttpReservationClient(RESERVATION_URL),
    new HttpTicketClient(TICKET_URL),
    new HttpNotificationClient(NOTIFICATION_URL)
  );

  buildApp(saga).listen(PORT, () => console.log(`Billing Service listening on :${PORT}`));
}
