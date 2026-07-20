import express from "express";
import { TicketService, TicketNotFoundError, TicketAlreadyRedeemedError } from "./TicketService";

export function buildApp(hmacSecret: string) {
  const ticketService = new TicketService(hmacSecret);
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  // Called by the Billing Saga after a successful charge (step 18-19).
  app.post("/tickets", async (req, res) => {
    const { reservationId } = req.body ?? {};
    if (!reservationId) return res.status(400).json({ error: "reservationId is required" });
    const ticket = await ticketService.issue(reservationId);
    return res.status(201).json({ ticketId: ticket.id, qrHash: ticket.qrHash, issuedAt: ticket.issuedAt });
  });

  app.post("/tickets/:id/validate", async (req, res) => {
    const { qrHash } = req.body ?? {};
    const result = await ticketService.validate(req.params.id, qrHash);
    return res.json(result);
  });

  app.post("/tickets/:id/redeem", async (req, res) => {
    const { qrHash } = req.body ?? {};
    try {
      const ticket = await ticketService.redeem(req.params.id, qrHash);
      return res.json({ redeemed: true, redeemedAt: ticket.redeemedAt });
    } catch (err) {
      if (err instanceof TicketNotFoundError) return res.status(404).json({ error: err.message });
      if (err instanceof TicketAlreadyRedeemedError) return res.status(409).json({ error: err.message });
      return res.status(400).json({ error: "hash_mismatch" });
    }
  });

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT ? Number(process.env.PORT) : 3004;
  const SECRET = process.env.TICKET_HMAC_SECRET ?? "dev-ticket-secret-change-me";
  buildApp(SECRET).listen(PORT, () => console.log(`Ticket Service listening on :${PORT}`));
}
