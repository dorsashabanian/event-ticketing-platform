import { v4 as uuid } from "uuid";
import { EventRecord, EventSearchQuery } from "./types";

/*
In-memory index — production would back this with a search-optimized store
fed asynchronously by SeatBooked/EventPublished
events from the Reservation Engine and Admin flows.
*/
export class CatalogService {
  private events = new Map<string, EventRecord>();

  async upsertEvent(event: Omit<EventRecord, "id"> & { id?: string }): Promise<EventRecord> {
    const id = event.id ?? uuid();
    const record: EventRecord = { ...event, id };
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
