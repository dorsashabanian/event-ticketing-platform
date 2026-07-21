import { v4 as uuid } from "uuid";
import { Venue, Sector, VenueNotFoundError, InvalidVenueError, venueCapacity } from "./types";

/**
Venue Management 
In-memory store here — swap for a Postgres without changing this class's public API.
*/
export class VenueService {
  private venues = new Map<string, Venue>();

  private validateSectors(sectors: Sector[]): void {
    if (!Array.isArray(sectors) || sectors.length === 0) {
      throw new InvalidVenueError("at least one sector is required");
    }
    const names = new Set<string>();
    for (const sector of sectors) {
      if (!sector.name || typeof sector.name !== "string") {
        throw new InvalidVenueError("every sector needs a non-empty name");
      }
      if (names.has(sector.name)) {
        throw new InvalidVenueError(`duplicate sector name: ${sector.name}`);
      }
      names.add(sector.name);
      if (!Number.isInteger(sector.rows) || sector.rows <= 0) {
        throw new InvalidVenueError(`sector "${sector.name}" needs rows > 0`);
      }
      if (!Number.isInteger(sector.seatsPerRow) || sector.seatsPerRow <= 0) {
        throw new InvalidVenueError(`sector "${sector.name}" needs seatsPerRow > 0`);
      }
    }
  }

  async createVenue(input: Omit<Venue, "id" | "createdAt">): Promise<Venue> {
    this.validateSectors(input.sectors);
    const venue: Venue = { ...input, id: uuid(), createdAt: Date.now() };
    this.venues.set(venue.id, venue);
    return venue;
  }

  async getVenue(id: string): Promise<Venue> {
    const venue = this.venues.get(id);
    if (!venue) throw new VenueNotFoundError(id);
    return venue;
  }

  async listVenues(): Promise<Venue[]> {
    return [...this.venues.values()];
  }

  async updateSectors(venueId: string, sectors: Sector[]): Promise<Venue> {
    const venue = await this.getVenue(venueId);
    this.validateSectors(sectors);
    const updated: Venue = { ...venue, sectors };
    this.venues.set(venueId, updated);
    return updated;
  }

  async getCapacity(venueId: string): Promise<number> {
    const venue = await this.getVenue(venueId);
    return venueCapacity(venue);
  }

  async sectorNames(venueId: string): Promise<Set<string>> {
    const venue = await this.getVenue(venueId);
    return new Set(venue.sectors.map((s) => s.name));
  }
}
