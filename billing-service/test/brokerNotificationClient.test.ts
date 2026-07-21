import { InMemoryBroker } from "../src/broker/InMemoryBroker";
import { BrokerNotificationClient } from "../src/BrokerNotificationClient";

describe("BrokerNotificationClient (ADR 0002: RabbitMQ instead of direct HTTP)", () => {
  it("publishes a payment.succeeded event matching the contracts/events envelope shape", async () => {
    const broker = new InMemoryBroker();
    const client = new BrokerNotificationClient(broker);

    await client.notify("user-1", "BOOKING_SUCCESS", {
      reservationId: "res-1",
      ticket: { ticketId: "ticket-1", qrHash: "qr-1" },
    });

    expect(broker.published).toHaveLength(1);
    const envelope = broker.published[0];
    expect(envelope.type).toBe("payment.succeeded");
    expect(envelope.version).toBe(1);
    expect(envelope.correlationId).toBe("res-1");
    expect(envelope.producer).toBe("billing-service");
    expect(envelope.id).toBeDefined();
    expect(envelope.occurredAt).toBeDefined();
    expect((envelope.data as any).reservationId).toBe("res-1");
    expect((envelope.data as any).ticket.ticketId).toBe("ticket-1");
  });

  it("publishes a payment.failed event with the failure reason", async () => {
    const broker = new InMemoryBroker();
    const client = new BrokerNotificationClient(broker);

    await client.notify("user-2", "BOOKING_FAILED", { reservationId: "res-2", reason: "card_declined" });

    const envelope = broker.published[0];
    expect(envelope.type).toBe("payment.failed");
    expect((envelope.data as any).reason).toBe("card_declined");
  });

  it("never throws even if the broker publish fails (notification loss must not affect the saga)", async () => {
    const broker = new InMemoryBroker();
    broker.publish = async () => {
      throw new Error("broker unreachable");
    };
    const client = new BrokerNotificationClient(broker);

    await expect(client.notify("user-1", "BOOKING_SUCCESS", { reservationId: "res-1" })).resolves.toBeUndefined();
  });

  it("gives every event for the same checkout the same correlationId", async () => {
    const broker = new InMemoryBroker();
    const client = new BrokerNotificationClient(broker);

    await client.notify("user-1", "BOOKING_SUCCESS", { reservationId: "res-shared", ticket: { ticketId: "t1" } });
    await client.notify("user-1", "BOOKING_FAILED", { reservationId: "res-shared", reason: "x" });

    expect(broker.published[0].correlationId).toBe("res-shared");
    expect(broker.published[1].correlationId).toBe("res-shared");
  });
});
