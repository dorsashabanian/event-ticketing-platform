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
