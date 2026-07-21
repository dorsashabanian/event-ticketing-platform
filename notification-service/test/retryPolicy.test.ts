import { getDeathCount, shouldSendToDeadLetter } from "../src/broker/retryPolicy";

describe("retryPolicy (x-death header interpretation)", () => {
  it("returns 0 when there is no x-death header (first delivery)", () => {
    expect(getDeathCount(undefined, "notification-service.retry-q")).toBe(0);
    expect(getDeathCount({}, "notification-service.retry-q")).toBe(0);
  });

  it("reads the death count for the matching queue", () => {
    const headers = {
      "x-death": [
        { queue: "notification-service.retry-q", count: 2, reason: "expired" },
        { queue: "notification-service.q", count: 5, reason: "rejected" },
      ],
    };
    expect(getDeathCount(headers, "notification-service.retry-q")).toBe(2);
    expect(getDeathCount(headers, "notification-service.q")).toBe(5);
    expect(getDeathCount(headers, "some-other-queue")).toBe(0);
  });

  it("does not dead-letter before reaching maxRetries", () => {
    const headers = { "x-death": [{ queue: "notification-service.retry-q", count: 2, reason: "expired" }] };
    expect(shouldSendToDeadLetter(headers, "notification-service.retry-q", 3)).toBe(false);
  });

  it("dead-letters once the death count reaches maxRetries", () => {
    const headers = { "x-death": [{ queue: "notification-service.retry-q", count: 3, reason: "expired" }] };
    expect(shouldSendToDeadLetter(headers, "notification-service.retry-q", 3)).toBe(true);
  });

  it("dead-letters when the death count exceeds maxRetries (defensive)", () => {
    const headers = { "x-death": [{ queue: "notification-service.retry-q", count: 10, reason: "expired" }] };
    expect(shouldSendToDeadLetter(headers, "notification-service.retry-q", 3)).toBe(true);
  });
});
