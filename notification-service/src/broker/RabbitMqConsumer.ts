import amqp, { ChannelModel, Channel, ConsumeMessage } from "amqplib";
import { NotificationDispatcher } from "../NotificationDispatcher";
import { EventEnvelope } from "./events";
import { mapEnvelopeToNotification } from "./eventMapping";
import { shouldSendToDeadLetter } from "./retryPolicy";

export const DOMAIN_EVENTS_EXCHANGE = "domain-events";
export const MAIN_QUEUE = "notification-service.q";
export const RETRY_QUEUE = "notification-service.retry-q";
export const DEAD_LETTER_QUEUE = "notification-service.dlq";
export const RETRY_TTL_MS = 5_000;
export const MAX_BROKER_RETRIES = 3;

const BOUND_ROUTING_KEYS = ["payment.succeeded", "payment.failed"];

export class RabbitMqConsumer {
  private connectionPromise: Promise<ChannelModel>;

  constructor(private url: string, private dispatcher: NotificationDispatcher) {
    this.connectionPromise = amqp.connect(this.url);
  }

  async start(): Promise<void> {
    const connection = await this.connectionPromise;
    const channel = await connection.createChannel();
    await channel.prefetch(1); // manual ack, one in-flight message at a time per consumer

    await channel.assertExchange(DOMAIN_EVENTS_EXCHANGE, "topic", { durable: true });

    await channel.assertQueue(RETRY_QUEUE, {
      durable: true,
      arguments: {
        "x-message-ttl": RETRY_TTL_MS,
        "x-dead-letter-exchange": "", // default exchange: routes to a queue named after the routing key
        "x-dead-letter-routing-key": MAIN_QUEUE,
      },
    });

    await channel.assertQueue(DEAD_LETTER_QUEUE, { durable: true });

    await channel.assertQueue(MAIN_QUEUE, {
      durable: true,
      arguments: {
        "x-dead-letter-exchange": "",
        "x-dead-letter-routing-key": RETRY_QUEUE,
      },
    });
    for (const routingKey of BOUND_ROUTING_KEYS) {
      await channel.bindQueue(MAIN_QUEUE, DOMAIN_EVENTS_EXCHANGE, routingKey);
    }

    await channel.consume(MAIN_QUEUE, (msg) => this.handleMessage(channel, msg), { noAck: false });
  }

  private async handleMessage(channel: Channel, msg: ConsumeMessage | null): Promise<void> {
    if (!msg) return; // consumer cancelled by the broker

    let envelope: EventEnvelope;
    try {
      envelope = JSON.parse(msg.content.toString());
    } catch {
      // Malformed message can never succeed on retry — dead-letter it immediately.
      channel.sendToQueue(DEAD_LETTER_QUEUE, msg.content, msg.properties);
      channel.ack(msg);
      return;
    }

    const mapped = mapEnvelopeToNotification(envelope);
    if (!mapped) {
      channel.ack(msg); // not an event type this service cares about
      return;
    }

    const outcome = await this.dispatcher.dispatch(mapped.userId, mapped.event, mapped.payload);

    if (outcome.delivered) {
      channel.ack(msg);
      return;
    }

    if (shouldSendToDeadLetter(msg.properties.headers, RETRY_QUEUE, MAX_BROKER_RETRIES)) {
      channel.sendToQueue(DEAD_LETTER_QUEUE, msg.content, msg.properties);
      channel.ack(msg); // remove from main queue; it now lives permanently in the DLQ
    } else {
      channel.nack(msg, false, false); // false,false = don't requeue to main queue; let the DLX route it to the retry queue
    }
  }

  async close(): Promise<void> {
    const connection = await this.connectionPromise;
    await connection.close();
  }
}
