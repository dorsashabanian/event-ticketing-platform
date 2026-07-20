import express from "express";
import { NotificationDispatcher } from "./NotificationDispatcher";
import { MockNotificationProvider } from "./NotificationProvider";

export function buildApp(dispatcher: NotificationDispatcher) {
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  // Consumed from the message broker in production 
  // Exposed as a direct HTTP endpoint here so other skeleton services can call it without a broker dependency.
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
  const dispatcher = new NotificationDispatcher(new MockNotificationProvider());
  buildApp(dispatcher).listen(PORT, () => console.log(`Notification Service listening on :${PORT}`));
}
