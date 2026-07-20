import express from "express";
import { CatalogService } from "./CatalogService";

export function buildApp() {
  const catalog = new CatalogService();
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  // Admin/Organizer publishes or updates an event
  app.post("/events", async (req, res) => {
    const event = await catalog.upsertEvent(req.body);
    return res.status(201).json(event);
  });

  app.get("/events/:id", async (req, res) => {
    const event = await catalog.getById(req.params.id);
    if (!event) return res.status(404).json({ error: "event_not_found" });
    return res.json(event);
  });

  // Optimized search & filtering
  app.get("/events", async (req, res) => {
    const { q, category, city, fromDate, toDate, onlyAvailable, page, pageSize } = req.query;
    const result = await catalog.search({
      q: q as string | undefined,
      category: category as string | undefined,
      city: city as string | undefined,
      fromDate: fromDate ? Number(fromDate) : undefined,
      toDate: toDate ? Number(toDate) : undefined,
      onlyAvailable: onlyAvailable === "true",
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
    return res.json(result);
  });

  // Internal endpoint the Reservation Engine calls asynchronously on booking
  app.post("/events/:id/decrement-availability", async (req, res) => {
    await catalog.decrementAvailableSeats(req.params.id, req.body?.by ?? 1);
    return res.status(204).send();
  });

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT ? Number(process.env.PORT) : 3002;
  buildApp().listen(PORT, () => console.log(`Catalog Service listening on :${PORT}`));
}
