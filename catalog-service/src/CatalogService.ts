import { v4 as uuid } from "uuid";
import { EventRecord, EventSearchQuery, InvalidEventPricingError } from "./types";
import { VenueService } from "./VenueService";


export class CatalogService {
  private events = new Map<string, EventRecord>();

  constructor(private venueService: VenueService) {}

  /**
  Admin Event Creation flow: validates that the venue
  exists, that any custom per-sector pricing only references real sectors,
  and defaults availableSeats to the venue's full capacity when the admin
  doesn't override it.
  */
  async upsertEvent(event: Omit<EventRecord, "id"> & { id?: string }): Promise<EventRecord> {
    const venue = await this.venueService.getVenue(event.venueId); // throws VenueNotFoundError if missing

    if (event.pricingBySector) {
      const validSectors = await this.venueService.sectorNames(event.venueId);
      for (const sectorName of Object.keys(event.pricingBySector)) {
        if (!validSectors.has(sectorName)) {
          throw new InvalidEventPricingError(
            `sector "${sectorName}" does not exist on venue ${event.venueId}`
          );
        }
      }
    }

    const id = event.id ?? uuid();
    const capacity = venue.sectors.reduce((sum, s) => sum + s.rows * s.seatsPerRow, 0);
    const record: EventRecord = {
      ...event,
      id,
      availableSeats: event.availableSeats ?? capacity,
    };
    this.events.set(id, record);
    return record;
  }

  async getById(id: string): Promise<EventRecord | undefined> {
    return this.events.get(id);
  }

  // Called by the Reservation Engine (async) whenever a seat is booked, to keep search results fresh
  async decrementAvailableSeats(eventId: string, by = 1): Promise<void> {
    const event = this.events.get(eventId);
    if (!event) return;
    event.availableSeats = Math.max(0, event.availableSeats - by);
  }

  // Resolves the price a buyer pays for a given sector, falling back to the event's minPrice
  async priceForSector(eventId: string, sectorName: string): Promise<number | undefined> {
    const event = this.events.get(eventId);
    if (!event) return undefined;
    return event.pricingBySector?.[sectorName] ?? event.minPrice;
  }

  async search(query: EventSearchQuery): Promise<{ results: EventRecord[]; total: number }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    let results = [...this.events.values()].filter((e) => e.status === "PUBLISHED");

    if (query.q) {
      const needle = query.q.toLowerCase();
      results = results.filter((e) => e.title.toLowerCase().includes(needle));
    }
    if (query.category) {
      results = results.filter((e) => e.category === query.category);
    }
    if (query.city) {
      results = results.filter((e) => e.city === query.city);
    }
    if (query.fromDate) {
      results = results.filter((e) => e.startsAt >= query.fromDate!);
    }
    if (query.toDate) {
      results = results.filter((e) => e.startsAt <= query.toDate!);
    }
    if (query.onlyAvailable) {
      results = results.filter((e) => e.availableSeats > 0);
    }

    results.sort((a, b) => a.startsAt - b.startsAt);

    const total = results.length;
    const start = (page - 1) * pageSize;
    return { results: results.slice(start, start + pageSize), total };
  }
}
