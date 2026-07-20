export interface ChargeResult {
  gatewayRefId: string;
  status: "CONFIRMED";
}

export class PaymentDeclinedError extends Error {
  constructor(reason: string) {
    super(`Payment declined: ${reason}`);
    this.name = "PaymentDeclinedError";
  }
}

export class PaymentTimeoutError extends Error {
  constructor() {
    super("Payment gateway timed out");
    this.name = "PaymentTimeoutError";
  }
}

export interface CheckoutRequest {
  reservationId: string;
  userId: string;
  eventId: string;
  amount: number;
  paymentToken: string;
}

export type CheckoutStatus = "CONFIRMED" | "CANCELLED";

export interface CheckoutResult {
  reservationId: string;
  status: CheckoutStatus;
  ticketId?: string;
  qrHash?: string;
  failureReason?: string;
}
