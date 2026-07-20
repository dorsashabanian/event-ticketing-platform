import { v4 as uuid } from "uuid";
import { ChargeResult, PaymentDeclinedError, PaymentTimeoutError } from "./types";

export interface PaymentGateway {
  charge(amount: number, token: string): Promise<ChargeResult>;
}


// Stand-in for a real payment gateway SDK/HTTP client

export class MockPaymentGateway implements PaymentGateway {
  constructor(
    private options: { failTokens?: Set<string>; timeoutTokens?: Set<string> } = {}
  ) {}

  async charge(amount: number, token: string): Promise<ChargeResult> {
    if (this.options.timeoutTokens?.has(token)) {
      throw new PaymentTimeoutError();
    }
    if (this.options.failTokens?.has(token) || amount <= 0) {
      throw new PaymentDeclinedError(amount <= 0 ? "invalid_amount" : "card_declined");
    }
    return { gatewayRefId: uuid(), status: "CONFIRMED" };
  }
}
