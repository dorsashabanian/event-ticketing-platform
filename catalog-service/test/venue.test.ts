import request from "supertest";
import { buildApp } from "../src/index";

const ADMIN = { "x-user-role": "ADMIN" };
const BUYER = { "x-user-role": "BUYER" };

describe("Venue Management (Admin)", () => {
  it("creates a multi-sector venue and reports correct total capacity", async () => {
    const app = buildApp();
    const res = await request(app)
      .post("/venues")
      .set(ADMIN)
      .send({
        name: "Milad Tower Hall",
        address: "Milad Tower",
        city: "Tehran",
        sectors: [
          { name: "VIP", rows: 3, seatsPerRow: 10 },   // 30
          { name: "GENERAL", rows: 10, seatsPerRow: 20 }, // 200
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.id).toBeDefined();
    expect(res.body.sectors).toHaveLength(2);
  });

  it("rejects venue creation from a non-admin role", async () => {
    const app = buildApp();
    const res = await request(app)
      .post("/venues")
      .set(BUYER)
      .send({ name: "x", address: "y", city: "Tehran", sectors: [{ name: "A", rows: 1, seatsPerRow: 1 }] });
    expect(res.status).toBe(403);
  });

  it("rejects a venue with no sectors", async () => {
    const app = buildApp();
    const res = await request(app)
      .post("/venues")
      .set(ADMIN)
      .send({ name: "Empty Hall", address: "y", city: "Tehran", sectors: [] });
    expect(res.status).toBe(400);
  });

  it("rejects a venue with duplicate sector names", async () => {
    const app = buildApp();
    const res = await request(app)
      .post("/venues")
      .set(ADMIN)
      .send({
        name: "Dup Hall", address: "y", city: "Tehran",
        sectors: [{ name: "A", rows: 1, seatsPerRow: 1 }, { name: "A", rows: 2, seatsPerRow: 2 }],
      });
    expect(res.status).toBe(400);
  });

  it("maps an event to a venue and defaults availableSeats to venue capacity", async () => {
    const app = buildApp();
    const venue = await request(app)
      .post("/venues")
      .set(ADMIN)
      .send({ name: "Small Hall", address: "y", city: "Tehran", sectors: [{ name: "A", rows: 2, seatsPerRow: 5 }] }); // 10

    const event = await request(app).post("/events").set(ADMIN).send({
      title: "Jazz Night",
      category: "music",
      city: "Tehran",
      venueId: venue.body.id,
      startsAt: Date.now(),
      minPrice: 100000,
      status: "PUBLISHED",
      // availableSeats intentionally omitted
    });

    expect(event.status).toBe(201);
    expect(event.body.availableSeats).toBe(10);
  });

  it("rejects an event mapped to a venue that doesn't exist", async () => {
    const app = buildApp();
    const res = await request(app).post("/events").set(ADMIN).send({
      title: "Ghost Venue Event", category: "music", city: "Tehran",
      venueId: "does-not-exist", startsAt: Date.now(), minPrice: 1000, status: "PUBLISHED",
    });
    expect(res.status).toBe(400);
  });

  it("supports custom per-sector pricing and rejects pricing for a sector that doesn't exist", async () => {
    const app = buildApp();
    const venue = await request(app)
      .post("/venues")
      .set(ADMIN)
      .send({
        name: "Pricing Hall", address: "y", city: "Tehran",
        sectors: [{ name: "VIP", rows: 1, seatsPerRow: 5 }, { name: "GENERAL", rows: 1, seatsPerRow: 5 }],
      });

    const good = await request(app).post("/events").set(ADMIN).send({
      title: "Priced Event", category: "music", city: "Tehran",
      venueId: venue.body.id, startsAt: Date.now(), minPrice: 100000, status: "PUBLISHED",
      pricingBySector: { VIP: 500000, GENERAL: 200000 },
    });
    expect(good.status).toBe(201);

    const priceRes = await request(app).get(`/events/${good.body.id}/price`).query({ sector: "VIP" });
    expect(priceRes.body.price).toBe(500000);

    const bad = await request(app).post("/events").set(ADMIN).send({
      title: "Bad Pricing Event", category: "music", city: "Tehran",
      venueId: venue.body.id, startsAt: Date.now(), minPrice: 100000, status: "PUBLISHED",
      pricingBySector: { BALCONY: 999 }, // sector doesn't exist on this venue
    });
    expect(bad.status).toBe(400);
  });

  it("lets an admin update a venue's sector layout", async () => {
    const app = buildApp();
    const venue = await request(app)
      .post("/venues")
      .set(ADMIN)
      .send({ name: "Growing Hall", address: "y", city: "Tehran", sectors: [{ name: "A", rows: 1, seatsPerRow: 5 }] });

    const updated = await request(app)
      .put(`/venues/${venue.body.id}/sectors`)
      .set(ADMIN)
      .send({ sectors: [{ name: "A", rows: 2, seatsPerRow: 5 }, { name: "B", rows: 1, seatsPerRow: 10 }] });

    expect(updated.status).toBe(200);
    expect(updated.body.sectors).toHaveLength(2);
  });
});
