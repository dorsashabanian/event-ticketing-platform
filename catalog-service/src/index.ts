import express from "express";
import { CatalogService } from "./CatalogService";
import { VenueService } from "./VenueService";
import { requireRole } from "./middleware";
import { VenueNotFoundError, InvalidVenueError, InvalidEventPricingError } from "./types";

export function buildApp() {
  const venueService = new VenueService();
  const catalog = new CatalogService(venueService);
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  // Venue Management (Admin)

  app.post("/venues", requireRole("ADMIN"), async (req, res) => {
    try {
      const venue = await venueService.createVenue(req.body);
      return res.status(201).json(venue);
    } catch (err) {
      if (err instanceof InvalidVenueError) return res.status(400).json({ error: err.message });
      return res.status(500).json({ error: "internal_error" });
    }
  });

  app.get("/venues", async (_req, res) => {
    return res.json(await venueService.listVenues());
  });

  app.get("/venues/:id", async (req, res) => {
    try {
      return res.json(await venueService.getVenue(req.params.id));
    } catch (err) {
      if (err instanceof VenueNotFoundError) return res.status(404).json({ error: err.message });
      return res.status(500).json({ error: "internal_error" });
    }
  });

  app.put("/venues/:id/sectors", requireRole("ADMIN"), async (req, res) => {
    try {
      const venue = await venueService.updateSectors(req.params.id, req.body?.sectors ?? []);
      return res.json(venue);
    } catch (err) {
      if (err instanceof VenueNotFoundError) return res.status(404).json({ error: err.message });
      if (err instanceof InvalidVenueError) return res.status(400).json({ error: err.message });
      return res.status(500).json({ error: "internal_error" });
    }
  });

  // Event Lifecycle

  app.post("/events", requireRole("ADMIN", "ORGANIZER"), async (req, res) => {
    try {
      const event = await catalog.upsertEvent(req.body);
      return res.status(201).json(event);
    } catch (err) {
      if (err instanceof VenueNotFoundError) return res.status(400).json({ error: err.message });
      if (err instanceof InvalidEventPricingError) return res.status(400).json({ error: err.message });
      return res.status(500).json({ error: "internal_error" });
    }
  });

  app.get("/events/:id", async (req, res) => {
    const event = await catalog.getById(req.params.id);
    if (!event) return res.status(404).json({ error: "event_not_found" });
    return res.json(event);
  });

  app.get("/events/:id/price", async (req, res) => {
    const sector = req.query.sector as string | undefined;
    if (!sector) return res.status(400).json({ error: "sector query param is required" });
    const price = await catalog.priceForSector(req.params.id, sector);
    if (price === undefined) return res.status(404).json({ error: "event_not_found" });
    return res.json({ sector, price });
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
