import request from "supertest";
import { buildApp } from "../src/index";
import { CheckoutSaga } from "../src/CheckoutSaga";
import { MockPaymentGateway } from "../src/MockPaymentGateway";
import { ReservationClient, TicketClient, NotificationClient } from "../src/clients";

class FakeReservationClient implements ReservationClient {
  confirmed: string[] = [];
  cancelled: string[] = [];
  async confirm(id: string) { this.confirmed.push(id); }
  async cancel(id: string) { this.cancelled.push(id); }
}

class FakeTicketClient implements TicketClient {
  async issue(reservationId: string) {
    return { ticketId: `ticket-${reservationId}`, qrHash: `qr-${reservationId}` };
  }
}

class FakeNotificationClient implements NotificationClient {
  events: { userId: string; event: string; payload: unknown }[] = [];
  async notify(userId: string, event: "BOOKING_SUCCESS" | "BOOKING_FAILED", payload: unknown) {
    this.events.push({ userId, event, payload });
  }
}

describe("CheckoutSaga", () => {
  it("happy path: charges, confirms reservation, issues ticket, notifies success", async () => {
    const gateway = new MockPaymentGateway();
    const reservationClient = new FakeReservationClient();
    const ticketClient = new FakeTicketClient();
    const notificationClient = new FakeNotificationClient();
    const saga = new CheckoutSaga(gateway, reservationClient, ticketClient, notificationClient);

    const result = await saga.execute({
      reservationId: "res-1", userId: "user-1", eventId: "event-1", amount: 250000, paymentToken: "tok_ok",
    });

    expect(result.status).toBe("CONFIRMED");
    expect(result.ticketId).toBe("ticket-res-1");
    expect(reservationClient.confirmed).toEqual(["res-1"]);
    expect(reservationClient.cancelled).toEqual([]);
    expect(notificationClient.events[0].event).toBe("BOOKING_SUCCESS");
  });

  it("compensates on payment decline: cancels reservation, notifies failure, never issues ticket", async () => {
    const gateway = new MockPaymentGateway({ failTokens: new Set(["tok_bad"]) });
    const reservationClient = new FakeReservationClient();
    const ticketClient = new FakeTicketClient();
    const notificationClient = new FakeNotificationClient();
    const saga = new CheckoutSaga(gateway, reservationClient, ticketClient, notificationClient);

    const result = await saga.execute({
      reservationId: "res-2", userId: "user-2", eventId: "event-1", amount: 250000, paymentToken: "tok_bad",
    });

    expect(result.status).toBe("CANCELLED");
    expect(result.failureReason).toContain("declined");
    expect(reservationClient.cancelled).toEqual(["res-2"]);
    expect(reservationClient.confirmed).toEqual([]);
    expect(notificationClient.events[0].event).toBe("BOOKING_FAILED");
  });

  it("compensates on gateway timeout the same way as a decline", async () => {
    const gateway = new MockPaymentGateway({ timeoutTokens: new Set(["tok_slow"]) });
    const reservationClient = new FakeReservationClient();
    const saga = new CheckoutSaga(gateway, reservationClient, new FakeTicketClient(), new FakeNotificationClient());

    const result = await saga.execute({
      reservationId: "res-3", userId: "user-3", eventId: "event-1", amount: 100000, paymentToken: "tok_slow",
    });

    expect(result.status).toBe("CANCELLED");
    expect(reservationClient.cancelled).toEqual(["res-3"]);
  });

  it("still compensates the reservation if ticket issuance fails after payment succeeds", async () => {
    const gateway = new MockPaymentGateway();
    const reservationClient = new FakeReservationClient();
    const failingTicketClient: TicketClient = {
      issue: async () => { throw new Error("ticket_service_unavailable"); },
    };
    const notificationClient = new FakeNotificationClient();
    const saga = new CheckoutSaga(gateway, reservationClient, failingTicketClient, notificationClient);

    const result = await saga.execute({
      reservationId: "res-4", userId: "user-4", eventId: "event-1", amount: 100000, paymentToken: "tok_ok",
    });

    expect(result.status).toBe("CANCELLED");
    expect(reservationClient.confirmed).toEqual(["res-4"]); // confirm happened before the failure
    expect(reservationClient.cancelled).toEqual(["res-4"]); // then compensated
  });
});

describe("Billing HTTP API", () => {
  it("POST /checkout returns 200 for a successful charge", async () => {
    const gateway = new MockPaymentGateway();
    const saga = new CheckoutSaga(gateway, new FakeReservationClient(), new FakeTicketClient(), new FakeNotificationClient());
    const app = buildApp(saga);

    const res = await request(app).post("/checkout").send({
      reservationId: "res-5", userId: "user-5", eventId: "event-1", amount: 100000, paymentToken: "tok_ok",
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("CONFIRMED");
  });

  it("POST /checkout returns 402 for a declined charge", async () => {
    const gateway = new MockPaymentGateway({ failTokens: new Set(["tok_bad"]) });
    const saga = new CheckoutSaga(gateway, new FakeReservationClient(), new FakeTicketClient(), new FakeNotificationClient());
    const app = buildApp(saga);

    const res = await request(app).post("/checkout").send({
      reservationId: "res-6", userId: "user-6", eventId: "event-1", amount: 100000, paymentToken: "tok_bad",
    });
    expect(res.status).toBe(402);
    expect(res.body.status).toBe("CANCELLED");
  });
});
