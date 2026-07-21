/**
 * RabbitMQ automatically appends an entry to the `x-death` header array every
 * time a message is dead-lettered from a given queue (this happens on every
 * hop through the retry-queue-with-TTL pattern below). Reading that header
 * lets the consumer count redeliveries without maintaining its own counter
 * — a small but real advantage of doing retries at the broker level instead
 * of purely in-process.
 */
export interface XDeathEntry {
  queue: string;
  count: number;
  reason: string;
}

export function getDeathCount(headers: Record<string, unknown> | undefined, queueName: string): number {
  const xDeath = headers?.["x-death"] as XDeathEntry[] | undefined;
  if (!Array.isArray(xDeath)) return 0;
  const entry = xDeath.find((d) => d.queue === queueName);
  return entry ? Number(entry.count) : 0;
}

export function shouldSendToDeadLetter(
  headers: Record<string, unknown> | undefined,
  retryQueueName: string,
  maxRetries: number
): boolean {
  return getDeathCount(headers, retryQueueName) >= maxRetries;
}
