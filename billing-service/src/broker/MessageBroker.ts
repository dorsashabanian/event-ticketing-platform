import { EventEnvelope } from "../events";

export interface MessageBroker {
  // Publishes a domain event envelope with routingKey = envelope.type 
  publish(envelope: EventEnvelope): Promise<void>;
  close(): Promise<void>;
}
