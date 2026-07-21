export interface EventRecord {
  id: string;
  title: string;
  category: string;
  city: string;
  venueId: string;
  startsAt: number; // epoch ms
  minPrice: number;
  availableSeats: number;
  status: "DRAFT" | "PUBLISHED";
  // Custom price per sector name
  pricingBySector?: Record<string, number>;
}

export interface EventSearchQuery {
  q?: string;
  category?: string;
  city?: string;
  fromDate?: number;
  toDate?: number;
  onlyAvailable?: boolean;
  page?: number;
  pageSize?: number;
}

// One block of seating within a venue 
export interface Sector {
  name: string;
  rows: number;
  seatsPerRow: number;
}

export interface Venue {
  id: string;
  name: string;
  address: string;
  city: string;
  sectors: Sector[];
  createdAt: number;
}

export function sectorCapacity(sector: Sector): number {
  return sector.rows * sector.seatsPerRow;
}

export function venueCapacity(venue: Venue): number {
  return venue.sectors.reduce((total, s) => total + sectorCapacity(s), 0);
}

export class VenueNotFoundError extends Error {
  constructor(id: string) {
    super(`Venue ${id} not found`);
    this.name = "VenueNotFoundError";
  }
}

export class InvalidVenueError extends Error {
  constructor(reason: string) {
    super(`Invalid venue: ${reason}`);
    this.name = "InvalidVenueError";
  }
}

export class InvalidEventPricingError extends Error {
  constructor(reason: string) {
    super(`Invalid event pricing: ${reason}`);
    this.name = "InvalidEventPricingError";
  }
}
