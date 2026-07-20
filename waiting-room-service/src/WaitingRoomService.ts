import { v4 as uuid } from "uuid";

export type SessionStatus = "WAITING" | "ADMITTED" | "EXPIRED";

interface QueueEntry {
  queueId: string;
  userId: string;
  joinedAt: number;
}

interface AdmittedSession {
  queueId: string;
  userId: string;
  admittedAt: number;
  expiresAt: number;
}

export interface QueueStatusResponse {
  status: SessionStatus;
  position?: number; // 1-based, only present while WAITING
  admissionToken?: string; // only present once ADMITTED
}


export class WaitingRoomService {
  private queues = new Map<string, QueueEntry[]>();
  private admitted = new Map<string, Map<string, AdmittedSession>>(); // eventId -> queueId -> session

  constructor(
    private roomCapacity: number,
    private sessionTtlMs: number = 5 * 60 * 1000
  ) {}

  private getQueue(eventId: string): QueueEntry[] {
    if (!this.queues.has(eventId)) this.queues.set(eventId, []);
    return this.queues.get(eventId)!;
  }

  private getAdmittedMap(eventId: string): Map<string, AdmittedSession> {
    if (!this.admitted.has(eventId)) this.admitted.set(eventId, new Map());
    return this.admitted.get(eventId)!;
  }

  // Sweeps expired admitted sessions for an event, then tries to admit from the queue.
  private reconcile(eventId: string): void {
    const now = Date.now();
    const admittedMap = this.getAdmittedMap(eventId);
    for (const [queueId, session] of admittedMap) {
      if (session.expiresAt <= now) {
        admittedMap.delete(queueId);
      }
    }

    const queue = this.getQueue(eventId);
    while (admittedMap.size < this.roomCapacity && queue.length > 0) {
      const next = queue.shift()!;
      admittedMap.set(next.queueId, {
        queueId: next.queueId,
        userId: next.userId,
        admittedAt: now,
        expiresAt: now + this.sessionTtlMs,
      });
    }
  }

  enqueue(eventId: string, userId: string): { queueId: string } {
    const queueId = uuid();
    this.getQueue(eventId).push({ queueId, userId, joinedAt: Date.now() });
    this.reconcile(eventId);
    return { queueId };
  }

  // Polled by the client
  getStatus(eventId: string, queueId: string): QueueStatusResponse {
    this.reconcile(eventId);

    const admittedMap = this.getAdmittedMap(eventId);
    const session = admittedMap.get(queueId);
    if (session) {
      return { status: "ADMITTED", admissionToken: session.queueId };
    }

    const queue = this.getQueue(eventId);
    const idx = queue.findIndex((e) => e.queueId === queueId);
    if (idx === -1) {
      return { status: "EXPIRED" };
    }
    return { status: "WAITING", position: idx + 1 };
  }

  /*
  Called once the user finishes (or abandons) checkout, to free the slot immediately
  instead of waiting for sessionTtlMs to elapse. 
  */
  release(eventId: string, queueId: string): void {
    this.getAdmittedMap(eventId).delete(queueId);
    this.reconcile(eventId);
  }

  // Observability hook for dashboards / load tests
  getStats(eventId: string): { waiting: number; admitted: number; capacity: number } {
    this.reconcile(eventId);
    return {
      waiting: this.getQueue(eventId).length,
      admitted: this.getAdmittedMap(eventId).size,
      capacity: this.roomCapacity,
    };
  }
}
