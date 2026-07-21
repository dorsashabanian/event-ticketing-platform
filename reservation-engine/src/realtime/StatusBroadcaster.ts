import { EventEmitter } from "events";
import { ReservationStatus } from "../domain/types";

export interface StatusUpdate {
  reservationId: string;
  eventId: string;
  status: ReservationStatus;
  at: number;
}

export class StatusBroadcaster extends EventEmitter {
  publish(update: StatusUpdate): void {
    this.emit("status", update);
    this.emit(`status:${update.reservationId}`, update);
  }

  onStatusChange(listener: (update: StatusUpdate) => void): void {
    this.on("status", listener);
  }

  onReservationStatusChange(reservationId: string, listener: (update: StatusUpdate) => void): () => void {
    this.on(`status:${reservationId}`, listener);
    return () => this.off(`status:${reservationId}`, listener);
  }
}
