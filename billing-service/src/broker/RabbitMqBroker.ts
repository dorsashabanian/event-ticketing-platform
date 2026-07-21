import amqp, { ChannelModel, ConfirmChannel } from "amqplib";
import { MessageBroker } from "./MessageBroker";
import { EventEnvelope } from "../events";

export const DOMAIN_EVENTS_EXCHANGE = "domain-events";

/*
 * Publishes domain events onto a durable topic exchange with publisher
 * confirms. Routing key = event type, so notification-service can bind to 
 * exactly the event types it cares about without billing-service knowing 
 * who's listening. This is what makes theBilling → Notification link genuinely 
 * decoupled instead of a disguised synchronous HTTP call.
 * 
 * Requires a running RabbitMQ instance. this class is exercised by 
 * contract/style tests via the MessageBroker interface, and end-to-end 
 * against a real broker via `npm run compose:verify`, not by the unit test suite.
 */
export class RabbitMqBroker implements MessageBroker {
  private connectionPromise: Promise<ChannelModel>;
  private channelPromise: Promise<ConfirmChannel>;

  constructor(private url: string) {
    this.connectionPromise = amqp.connect(this.url);
    this.channelPromise = this.connectionPromise.then(async (connection) => {
      const channel = await connection.createConfirmChannel();
      await channel.assertExchange(DOMAIN_EVENTS_EXCHANGE, "topic", { durable: true });
      return channel;
    });
  }

  async publish(envelope: EventEnvelope): Promise<void> {
    const channel = await this.channelPromise;
    const payload = Buffer.from(JSON.stringify(envelope));

    await new Promise<void>((resolve, reject) => {
      channel.publish(
        DOMAIN_EVENTS_EXCHANGE,
        envelope.type,
        payload,
        { persistent: true, contentType: "application/json", messageId: envelope.id },
        (err) => (err ? reject(err) : resolve())
      );
    });
  }

  async close(): Promise<void> {
    const connection = await this.connectionPromise;
    await connection.close();
  }
}
