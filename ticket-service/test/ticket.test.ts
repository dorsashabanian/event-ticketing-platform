import request from "supertest";
import { buildApp } from "../src/index";

const app = buildApp("test-secret");

describe("Ticket Service", () => {
  it("issues a ticket with a verifiable QR hash", async () => {
    const res = await request(app).post("/tickets").send({ reservationId: "res-1" });
    expect(res.status).toBe(201);
    expect(res.body.ticketId).toBeDefined();
    expect(res.body.qrHash).toBeDefined();
  });

  it("is idempotent: issuing twice for the same reservation returns the same ticket", async () => {
    const first = await request(app).post("/tickets").send({ reservationId: "res-2" });
    const second = await request(app).post("/tickets").send({ reservationId: "res-2" });
    expect(second.body.ticketId).toBe(first.body.ticketId);
  });

  it("validates a genuine ticket", async () => {
    const issued = await request(app).post("/tickets").send({ reservationId: "res-3" });
    const res = await request(app)
      .post(`/tickets/${issued.body.ticketId}/validate`)
      .send({ qrHash: issued.body.qrHash });
    expect(res.body.valid).toBe(true);
  });

  it("rejects a tampered QR hash", async () => {
    const issued = await request(app).post("/tickets").send({ reservationId: "res-4" });
    const res = await request(app)
      .post(`/tickets/${issued.body.ticketId}/validate`)
      .send({ qrHash: "tampered-hash" });
    expect(res.body.valid).toBe(false);
    expect(res.body.reason).toBe("hash_mismatch");
  });

  it("redeems a ticket once, and rejects a second redemption", async () => {
    const issued = await request(app).post("/tickets").send({ reservationId: "res-5" });
    const first = await request(app)
      .post(`/tickets/${issued.body.ticketId}/redeem`)
      .send({ qrHash: issued.body.qrHash });
    expect(first.status).toBe(200);

    const second = await request(app)
      .post(`/tickets/${issued.body.ticketId}/redeem`)
      .send({ qrHash: issued.body.qrHash });
    expect(second.status).toBe(409);
  });
});
