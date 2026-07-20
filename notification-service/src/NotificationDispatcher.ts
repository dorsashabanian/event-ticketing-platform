import { v4 as uuid } from "uuid";
import { Channel, NotificationProvider } from "./NotificationProvider";

export type NotificationEvent = "BOOKING_SUCCESS" | "BOOKING_FAILED";

export interface DeadLetter {
  id: string;
  userId: string;
  event: NotificationEvent;
  payload: unknown;
  attempts: number;
  lastError: string;
  failedAt: number;
}

export interface DispatchOutcome {
  id: string;
  delivered: boolean;
  attempts: number;
  channel: Channel;
}

/*
Implements the retry + dead-letter-queue behavior from the Notification
Flow sequence diagram's "alt: delivery failure" branch
*/
export class NotificationDispatcher {
  private deadLetters: DeadLetter[] = [];

  constructor(
    private provider: NotificationProvider,
    private maxAttempts = 3,
    private backoffMs = (attempt: number) => Math.min(1000 * 2 ** attempt, 5000)
  ) {}

  private renderMessage(event: NotificationEvent, payload: unknown): string {
    if (event === "BOOKING_SUCCESS") return `Your booking is confirmed! ${JSON.stringify(payload)}`;
    return `Your booking could not be completed. ${JSON.stringify(payload)}`;
  }

  private selectChannel(userId: string): Channel {
    // In production this reads the user's notification preferences
    // dependency-free skeleton
    return "EMAIL";
  }

  async dispatch(userId: string, event: NotificationEvent, payload: unknown): Promise<DispatchOutcome> {
    const channel = this.selectChannel(userId);
    const message = this.renderMessage(event, payload);
    const id = uuid();

    let lastError = "";
    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      try {
        await this.provider.send(userId, channel, message);
        return { id, delivered: true, attempts: attempt, channel };
      } catch (err) {
        lastError = err instanceof Error ? err.message : "unknown_error";
        if (attempt < this.maxAttempts) {
          await this.sleep(this.backoffMs(attempt));
        }
      }
    }

    // All retries exhausted -> dead-letter queue instead of losing the event
    this.deadLetters.push({
      id,
      userId,
      event,
      payload,
      attempts: this.maxAttempts,
      lastError,
      failedAt: Date.now(),
    });
    return { id, delivered: false, attempts: this.maxAttempts, channel };
  }

  getDeadLetters(): DeadLetter[] {
    return [...this.deadLetters];
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
