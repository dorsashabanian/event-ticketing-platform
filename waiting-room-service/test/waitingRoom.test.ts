import request from "supertest";
import { WaitingRoomService } from "../src/WaitingRoomService";
import { buildApp } from "../src/index";

describe("WaitingRoomService (Risk R2: traffic spikes)", () => {
  it("admits up to capacity immediately, queues the rest with correct positions", () => {
    const service = new WaitingRoomService(2, 60_000);
    const a = service.enqueue("event-1", "user-a");
    const b = service.enqueue("event-1", "user-b");
    const c = service.enqueue("event-1", "user-c");

    expect(service.getStatus("event-1", a.queueId).status).toBe("ADMITTED");
    expect(service.getStatus("event-1", b.queueId).status).toBe("ADMITTED");
    expect(service.getStatus("event-1", c.queueId)).toEqual({ status: "WAITING", position: 1 });
  });

  it("admits the next person once an admitted session is released", () => {
    const service = new WaitingRoomService(1, 60_000);
    const a = service.enqueue("event-1", "user-a");
    const b = service.enqueue("event-1", "user-b");

    expect(service.getStatus("event-1", a.queueId).status).toBe("ADMITTED");
    expect(service.getStatus("event-1", b.queueId).status).toBe("WAITING");

    service.release("event-1", a.queueId);

    expect(service.getStatus("event-1", b.queueId).status).toBe("ADMITTED");
  });

  it("auto-expires an admitted session after the TTL, freeing the slot", async () => {
    const service = new WaitingRoomService(1, 10); // 10ms TTL
    const a = service.enqueue("event-1", "user-a");
    const b = service.enqueue("event-1", "user-b");
    expect(service.getStatus("event-1", a.queueId).status).toBe("ADMITTED");
    expect(service.getStatus("event-1", b.queueId).status).toBe("WAITING");

    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(service.getStatus("event-1", b.queueId).status).toBe("ADMITTED");
  });

  it("keeps per-event queues independent", () => {
    const service = new WaitingRoomService(1, 60_000);
    const a = service.enqueue("event-1", "user-a");
    const b = service.enqueue("event-2", "user-b");

    expect(service.getStatus("event-1", a.queueId).status).toBe("ADMITTED");
    expect(service.getStatus("event-2", b.queueId).status).toBe("ADMITTED");
  });

  it("50 concurrent joins against capacity 5 never admits more than 5 at once", () => {
    const service = new WaitingRoomService(5, 60_000);
    const ids = Array.from({ length: 50 }, (_, i) => service.enqueue("event-1", `user-${i}`).queueId);

    const admittedCount = ids.filter((id) => service.getStatus("event-1", id).status === "ADMITTED").length;
    expect(admittedCount).toBe(5);
    expect(service.getStats("event-1")).toEqual({ waiting: 45, admitted: 5, capacity: 5 });
  });
});

describe("Waiting Room HTTP API", () => {
  it("join returns 202 with either ADMITTED or WAITING status", async () => {
    const service = new WaitingRoomService(1, 60_000);
    const app = buildApp(service);

    const res = await request(app).post("/events/event-1/waiting-room/join").send({ userId: "user-a" });
    expect(res.status).toBe(202);
    expect(res.body.status).toBe("ADMITTED");
  });

  it("stats endpoint reports capacity, waiting, and admitted counts", async () => {
    const service = new WaitingRoomService(1, 60_000);
    const app = buildApp(service);
    await request(app).post("/events/event-1/waiting-room/join").send({ userId: "user-a" });
    await request(app).post("/events/event-1/waiting-room/join").send({ userId: "user-b" });

    const res = await request(app).get("/events/event-1/waiting-room/stats");
    expect(res.body).toEqual({ waiting: 1, admitted: 1, capacity: 1 });
  });
});
