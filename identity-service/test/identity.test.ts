import request from "supertest";
import { buildApp } from "../src/index";

const app = buildApp("test-secret");

describe("Identity Service", () => {
  it("registers a user, rejects duplicate email", async () => {
    const res1 = await request(app).post("/auth/register").send({ email: "a@x.com", password: "pw123456" });
    expect(res1.status).toBe(201);
    expect(res1.body.role).toBe("BUYER");

    const res2 = await request(app).post("/auth/register").send({ email: "a@x.com", password: "other" });
    expect(res2.status).toBe(409);
  });

  it("logs in and returns a usable access token", async () => {
    await request(app).post("/auth/register").send({ email: "b@x.com", password: "pw123456" });
    const login = await request(app).post("/auth/login").send({ email: "b@x.com", password: "pw123456" });
    expect(login.status).toBe(200);
    expect(login.body.accessToken).toBeDefined();

    const me = await request(app).get("/auth/me").set("Authorization", `Bearer ${login.body.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.email).toBe("b@x.com");
  });

  it("rejects login with wrong password", async () => {
    await request(app).post("/auth/register").send({ email: "c@x.com", password: "correct" });
    const res = await request(app).post("/auth/login").send({ email: "c@x.com", password: "wrong" });
    expect(res.status).toBe(401);
  });

  it("blocks non-admin roles from admin routes (RBAC)", async () => {
    await request(app).post("/auth/register").send({ email: "d@x.com", password: "pw123456", role: "BUYER" });
    const login = await request(app).post("/auth/login").send({ email: "d@x.com", password: "pw123456" });

    const res = await request(app).get("/admin/ping").set("Authorization", `Bearer ${login.body.accessToken}`);
    expect(res.status).toBe(403);
  });

  it("does not allow public registration to assign a privileged role", async () => {
    const registration = await request(app)
      .post("/auth/register")
      .send({ email: "role-escalation@x.com", password: "pw123456", role: "ADMIN" });

    expect(registration.status).toBe(201);
    expect(registration.body.role).toBe("BUYER");
  });

  it("rejects requests with no token", async () => {
    const res = await request(app).get("/auth/me");
    expect(res.status).toBe(401);
  });

  it("can seed a privileged local demo account without weakening public registration", async () => {
    const seededApp = buildApp("seed-secret", [{ email: "admin@demo.local", password: "AdminPass123!", role: "ADMIN" }]);
    const login = await request(seededApp).post("/auth/login").send({ email: "admin@demo.local", password: "AdminPass123!" });
    expect(login.status).toBe(200);
    const me = await request(seededApp).get("/auth/me").set("Authorization", `Bearer ${login.body.accessToken}`);
    expect(me.body.role).toBe("ADMIN");
  });
});
