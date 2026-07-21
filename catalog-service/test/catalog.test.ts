import request from "supertest";
import { buildApp } from "../src/index";

const app = buildApp();
const ADMIN = { "x-user-role": "ADMIN" };

async function seed() {
  const venue = await request(app)
    .post("/venues")
    .set(ADMIN)
    .send({
      name: "Azadi Hall",
      address: "Azadi Sq.",
      city: "Tehran",
      sectors: [{ name: "GENERAL", rows: 2, seatsPerRow: 3 }], // capacity 6
    });

  await request(app).post("/events").set(ADMIN).send({
    title: "Persian Rock Night",
    category: "music",
    city: "Tehran",
    venueId: venue.body.id,
    startsAt: Date.parse("2026-08-01"),
    minPrice: 200000,
    availableSeats: 5,
    status: "PUBLISHED",
  });
  await request(app).post("/events").set(ADMIN).send({
    title: "Standup Comedy Gala",
    category: "comedy",
    city: "Tehran",
    venueId: venue.body.id,
    startsAt: Date.parse("2026-09-01"),
    minPrice: 150000,
    availableSeats: 0,
    status: "PUBLISHED",
  });
  await request(app).post("/events").set(ADMIN).send({
    title: "Draft Event (unpublished)",
    category: "music",
    city: "Tehran",
    venueId: venue.body.id,
    startsAt: Date.parse("2026-10-01"),
    minPrice: 100000,
    availableSeats: 10,
    status: "DRAFT",
  });
}

describe("Catalog Service", () => {
  beforeAll(seed);

  it("only returns PUBLISHED events", async () => {
    const res = await request(app).get("/events");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
  });

  it("filters by category", async () => {
    const res = await request(app).get("/events").query({ category: "comedy" });
    expect(res.body.total).toBe(1);
    expect(res.body.results[0].title).toBe("Standup Comedy Gala");
  });

  it("filters by free-text search", async () => {
    const res = await request(app).get("/events").query({ q: "rock" });
    expect(res.body.total).toBe(1);
  });

  it("filters onlyAvailable", async () => {
    const res = await request(app).get("/events").query({ onlyAvailable: "true" });
    expect(res.body.total).toBe(1);
    expect(res.body.results[0].title).toBe("Persian Rock Night");
  });

  it("returns 404 for missing event", async () => {
    const res = await request(app).get("/events/does-not-exist");
    expect(res.status).toBe(404);
  });

  it("rejects event creation without an ADMIN/ORGANIZER role header", async () => {
    const res = await request(app).post("/events").send({
      title: "Sneaky Event", category: "music", city: "Tehran",
      venueId: "whatever", startsAt: Date.now(), minPrice: 1000, availableSeats: 1, status: "PUBLISHED",
    });
    expect(res.status).toBe(403);
  });
});
