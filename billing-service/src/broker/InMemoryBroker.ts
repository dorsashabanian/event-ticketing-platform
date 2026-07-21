import { EventEmitter } from "events";
import { MessageBroker } from "./MessageBroker";
import { EventEnvelope } from "../events";

// Test double standing in for RabbitMQ 

export class InMemoryBroker extends EventEmitter implements MessageBroker {
  public published: EventEnvelope[] = [];

  async publish(envelope: EventEnvelope): Promise<void> {
    this.published.push(envelope);
    this.emit(envelope.type, envelope);
  }

  async close(): Promise<void> {
    this.removeAllListeners();
  }
}
