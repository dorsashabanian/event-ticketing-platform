import request from "supertest";
import { buildApp } from "../src/index";
import { NotificationDispatcher } from "../src/NotificationDispatcher";
import { MockNotificationProvider } from "../src/NotificationProvider";

describe("NotificationDispatcher", () => {
  it("delivers on the first attempt for a healthy provider", async () => {
    const dispatcher = new NotificationDispatcher(new MockNotificationProvider(), 3, () => 1);
    const outcome = await dispatcher.dispatch("user-1", "BOOKING_SUCCESS", { reservationId: "r1" });
    expect(outcome.delivered).toBe(true);
    expect(outcome.attempts).toBe(1);
  });

  it("retries with backoff and eventually delivers if the provider recovers is not tested here; verifies exhaustion instead", async () => {
    const dispatcher = new NotificationDispatcher(
      new MockNotificationProvider(new Set(["flaky-user"])),
      3,
      () => 1 // near-zero backoff to keep the test fast
    );
    const outcome = await dispatcher.dispatch("flaky-user", "BOOKING_SUCCESS", { reservationId: "r2" });

    expect(outcome.delivered).toBe(false);
    expect(outcome.attempts).toBe(3);
  });

  it("sends failed notifications to the dead-letter queue after exhausting retries", async () => {
    const dispatcher = new NotificationDispatcher(
      new MockNotificationProvider(new Set(["flaky-user"])),
      2,
      () => 1
    );
    await dispatcher.dispatch("flaky-user", "BOOKING_FAILED", { reservationId: "r3" });

    const dlq = dispatcher.getDeadLetters();
    expect(dlq).toHaveLength(1);
    expect(dlq[0].userId).toBe("flaky-user");
    expect(dlq[0].attempts).toBe(2);
  });
});

describe("Notification HTTP API", () => {
  it("POST /notify returns 200 on successful delivery", async () => {
    const dispatcher = new NotificationDispatcher(new MockNotificationProvider(), 3, () => 1);
    const app = buildApp(dispatcher);
    const res = await request(app).post("/notify").send({ userId: "user-1", event: "BOOKING_SUCCESS", payload: {} });
    expect(res.status).toBe(200);
  });

  it("POST /notify returns 202 and records a dead letter when delivery ultimately fails", async () => {
    const dispatcher = new NotificationDispatcher(
      new MockNotificationProvider(new Set(["user-2"])),
      2,
      () => 1
    );
    const app = buildApp(dispatcher);
    const res = await request(app).post("/notify").send({ userId: "user-2", event: "BOOKING_FAILED", payload: {} });
    expect(res.status).toBe(202);

    const dlqRes = await request(app).get("/dead-letters");
    expect(dlqRes.body).toHaveLength(1);
  });
});
