export type Channel = "SMS" | "EMAIL";

export interface DeliveryResult {
  delivered: boolean;
  providerRef?: string;
}

export interface NotificationProvider {
  send(userId: string, channel: Channel, message: string): Promise<DeliveryResult>;
}

export class MockNotificationProvider implements NotificationProvider {
  constructor(private flakyUserIds: Set<string> = new Set()) {}

  async send(userId: string, channel: Channel, message: string): Promise<DeliveryResult> {
    if (this.flakyUserIds.has(userId)) {
      throw new Error("provider_temporarily_unavailable");
    }
    return { delivered: true, providerRef: `${channel}-${Date.now()}` };
  }
}
