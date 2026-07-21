import request from "supertest";
import express from "express";
import jwt from "jsonwebtoken";
import { Server } from "http";
import { buildApp } from "../src/index";
import { RateLimiter } from "../src/RateLimiter";
import { ServiceRoute } from "../src/routes";

const JWT_SECRET = "test-secret";

function signToken(payload: object) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "15m" });
}

describe("API Gateway", () => {
  let fakeService: Server;
  let fakeServicePort: number;

  beforeAll(async () => {
    /* 
    A minimal stand-in for a downstream service 
    so we can test real proxying without spinning up the full stack.
    */
    const target = express();
    target.get("/events", (_req, res) => res.json({ results: ["event-a"] }));
    target.post("/auth/register", express.json(), (req, res) => res.status(201).json(req.body));
    target.get("/whoami", (req, res) => res.json({ userId: req.headers["x-user-id"] ?? null }));
    target.get("/", (req, res) => res.json({ userId: req.headers["x-user-id"] ?? null }));
    await new Promise<void>((resolve) => {
      fakeService = target.listen(0, () => {
        fakeServicePort = (fakeService.address() as any).port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => fakeService.close(() => resolve()));
  });

  function buildTestApp(extraRoutes: ServiceRoute[] = []) {
    const routes: ServiceRoute[] = [
      { pathPrefix: "/catalog", target: `http://localhost:${fakeServicePort}`, stripPrefix: true },
      ...extraRoutes,
    ];
    const limiter = new RateLimiter({ capacity: 100, refillPerSecond: 100 });
    return buildApp(JWT_SECRET, routes, limiter);
  }

  it("allows public catalog browsing without a token", async () => {
    const app = buildTestApp();
    const res = await request(app).get("/catalog/events");
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual(["event-a"]);
  });

  it("still requires auth for POST under a prefix that is public for GET (regression)", async () => {
    // /catalog/events is public for browsing (GET) but creating an event (POST)
    // must stay behind auth+role checks — a path-only allowlist would wrongly
    // let this through.
    const app = buildTestApp();
    const res = await request(app).post("/catalog/events").send({ title: "Sneaky Event" });
    expect(res.status).toBe(401);
  });

  it("allows public registration through the identity prefix", async () => {
    const app = buildTestApp([
      { pathPrefix: "/identity", target: `http://localhost:${fakeServicePort}`, stripPrefix: true },
    ]);
    const res = await request(app)
      .post("/identity/auth/register")
      .send({ email: "buyer@example.com", password: "strong-password" });
    expect(res.status).toBe(201);
    expect(res.body.email).toBe("buyer@example.com");
  });

  it("returns and forwards a correlation id", async () => {
    const app = buildTestApp();
    const res = await request(app).get("/catalog/events").set("x-correlation-id", "request-123");
    expect(res.status).toBe(200);
    expect(res.headers["x-correlation-id"]).toBe("request-123");
  });

  it("rejects protected routes with no Authorization header", async () => {
    const app = buildTestApp([
      { pathPrefix: "/reservations", target: `http://localhost:${fakeServicePort}`, stripPrefix: false },
    ]);
    const res = await request(app).get("/reservations/anything");
    expect(res.status).toBe(401);
  });

  it("rejects an expired/invalid token", async () => {
    const app = buildTestApp([
      { pathPrefix: "/reservations", target: `http://localhost:${fakeServicePort}`, stripPrefix: false },
    ]);
    const res = await request(app)
      .get("/reservations/anything")
      .set("Authorization", "Bearer not-a-real-token");
    expect(res.status).toBe(401);
  });

  it("injects x-user-id for downstream services once authenticated", async () => {
    const app = buildTestApp([
      { pathPrefix: "/whoami", target: `http://localhost:${fakeServicePort}`, stripPrefix: false },
    ]);
    const token = signToken({ sub: "user-42", email: "u@x.com", role: "BUYER" });
    const res = await request(app).get("/whoami").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.userId).toBe("user-42");
  });

  it("returns 429 once the caller's rate limit bucket is exhausted", async () => {
    const limiter = new RateLimiter({ capacity: 2, refillPerSecond: 0 });
    const routes: ServiceRoute[] = [
      { pathPrefix: "/catalog", target: `http://localhost:${fakeServicePort}`, stripPrefix: true },
    ];
    const app = buildApp(JWT_SECRET, routes, limiter);

    const r1 = await request(app).get("/catalog/events");
    const r2 = await request(app).get("/catalog/events");
    const r3 = await request(app).get("/catalog/events");

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
  });

  it("returns 404 for an authenticated request to a path with no matching route", async () => {
    const app = buildTestApp();
    const token = signToken({ sub: "user-1", email: "u@x.com", role: "BUYER" });
    const res = await request(app).get("/does-not-exist").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(404);
  });
});
