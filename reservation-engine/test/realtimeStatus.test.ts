import { createServer } from "http";
import WebSocket from "ws";
import RedisMock from "ioredis-mock";
import { RedisLockService } from "../src/lock/RedisLockService";
import { InMemoryReservationRepository } from "../src/repositories/InMemoryReservationRepository";
import { ReservationService } from "../src/services/ReservationService";
import { StatusBroadcaster } from "../src/realtime/StatusBroadcaster";
import { attachStatusWebSocketServer } from "../src/realtime/wsServer";

function buildRealtimeStack() {
  const redis = new RedisMock();
  const lockService = new RedisLockService(redis as any);
  const repository = new InMemoryReservationRepository();
  const broadcaster = new StatusBroadcaster();
  const service = new ReservationService(lockService, repository, 60_000, broadcaster);
  return { service, broadcaster };
}

async function startServer(broadcaster: StatusBroadcaster) {
  const httpServer = createServer();
  attachStatusWebSocketServer(httpServer, broadcaster);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  const port = (httpServer.address() as any).port;
  return { httpServer, port };
}

function waitForMessage(socket: WebSocket): Promise<any> {
  return new Promise((resolve) => {
    socket.once("message", (raw) => resolve(JSON.parse(raw.toString())));
  });
}

describe("Real-time reservation status updates (WebSocket)", () => {
  it("pushes a status update to a subscribed client the instant the reservation is confirmed", async () => {
    const { service, broadcaster } = buildRealtimeStack();
    const { httpServer, port } = await startServer(broadcaster);

    const reservation = await service.createReservation("user-1", "event-1", ["A1"]);

    const socket = new WebSocket(`ws://localhost:${port}/ws/reservations`);
    await new Promise((resolve) => socket.once("open", resolve));

    const subscribedAck = waitForMessage(socket);
    socket.send(JSON.stringify({ type: "subscribe", reservationId: reservation.id }));
    const ack = await subscribedAck;
    expect(ack).toEqual({ type: "subscribed", reservationId: reservation.id });

    const nextUpdate = waitForMessage(socket);
    await service.confirmReservation(reservation.id);
    const update = await nextUpdate;

    expect(update).toMatchObject({
      type: "status",
      reservationId: reservation.id,
      eventId: "event-1",
      status: "CONFIRMED",
    });

    socket.close();
    httpServer.close();
  });

  it("only delivers updates for the reservation a client subscribed to, not other reservations", async () => {
    const { service, broadcaster } = buildRealtimeStack();
    const { httpServer, port } = await startServer(broadcaster);

    const resA = await service.createReservation("user-a", "event-1", ["A1"]);
    const resB = await service.createReservation("user-b", "event-1", ["A2"]);

    const socket = new WebSocket(`ws://localhost:${port}/ws/reservations`);
    await new Promise((resolve) => socket.once("open", resolve));
    const subscribedAck = waitForMessage(socket);
    socket.send(JSON.stringify({ type: "subscribe", reservationId: resA.id }));
    await subscribedAck;

    const messages: any[] = [];
    socket.on("message", (raw) => messages.push(JSON.parse(raw.toString())));

    await service.cancelReservation(resB.id); // different reservation — should NOT arrive
    await service.confirmReservation(resA.id); // this one should arrive

    await new Promise((resolve) => setTimeout(resolve, 50)); // let events flush

    const statusMessages = messages.filter((m) => m.type === "status");
    expect(statusMessages).toHaveLength(1);
    expect(statusMessages[0].reservationId).toBe(resA.id);
    expect(statusMessages[0].status).toBe("CONFIRMED");

    socket.close();
    httpServer.close();
  });

  it("stops delivering updates after the client disconnects (no leaked listeners)", async () => {
    const { service, broadcaster } = buildRealtimeStack();
    const { httpServer, port } = await startServer(broadcaster);

    const reservation = await service.createReservation("user-1", "event-1", ["A1"]);
    const socket = new WebSocket(`ws://localhost:${port}/ws/reservations`);
    await new Promise((resolve) => socket.once("open", resolve));
    const subscribedAck = waitForMessage(socket);
    socket.send(JSON.stringify({ type: "subscribe", reservationId: reservation.id }));
    await subscribedAck;

    expect(broadcaster.listenerCount(`status:${reservation.id}`)).toBe(1);

    await new Promise<void>((resolve) => {
      socket.once("close", () => resolve());
      socket.close();
    });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(broadcaster.listenerCount(`status:${reservation.id}`)).toBe(0);

    httpServer.close();
  });
});
