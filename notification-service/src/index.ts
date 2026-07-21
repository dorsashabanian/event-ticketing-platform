import express from "express";
import { NotificationDispatcher } from "./NotificationDispatcher";
import { MockNotificationProvider } from "./NotificationProvider";
import { RabbitMqConsumer } from "./broker/RabbitMqConsumer";

export function buildApp(dispatcher: NotificationDispatcher) {
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  // Manual/legacy path — the primary path is now the RabbitMQ consumer below
  // (ADR 0002), but this stays useful for local testing without a broker.
  app.post("/notify", async (req, res) => {
    const { userId, event, payload } = req.body ?? {};
    if (!userId || !event) {
      return res.status(400).json({ error: "userId and event are required" });
    }
    const outcome = await dispatcher.dispatch(userId, event, payload);
    return res.status(outcome.delivered ? 200 : 202).json(outcome); // 202: accepted but queued to DLQ
  });

  app.get("/dead-letters", (_req, res) => {
    return res.json(dispatcher.getDeadLetters());
  });

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT ? Number(process.env.PORT) : 3005;
  const RABBITMQ_URL = process.env.RABBITMQ_URL ?? "amqp://localhost:5672";

  const dispatcher = new NotificationDispatcher(new MockNotificationProvider());

  const consumer = new RabbitMqConsumer(RABBITMQ_URL, dispatcher);
  consumer.start()
    .then(() => console.log("Notification Service: RabbitMQ consumer started"))
    .catch((err) => console.error("Notification Service: failed to start RabbitMQ consumer", err));

  buildApp(dispatcher).listen(PORT, () => console.log(`Notification Service listening on :${PORT}`));
}
