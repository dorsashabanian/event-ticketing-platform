import express from "express";
import { AuthService } from "./AuthService";
import { authenticate, requireRole, AuthenticatedRequest } from "./middleware";
import { EmailAlreadyRegisteredError, InvalidCredentialsError } from "./types";

export function buildApp(jwtSecret: string) {
  const authService = new AuthService(jwtSecret);
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  app.post("/auth/register", async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      return res.status(400).json({ error: "email and password are required" });
    }
    try {
      // Public registration must never grant a caller-selected privileged role.
      const user = await authService.register(email, password, "BUYER");
      return res.status(201).json({ id: user.id, email: user.email, role: user.role });
    } catch (err) {
      if (err instanceof EmailAlreadyRegisteredError) {
        return res.status(409).json({ error: err.message });
      }
      return res.status(500).json({ error: "internal_error" });
    }
  });

  app.post("/auth/login", async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      return res.status(400).json({ error: "email and password are required" });
    }
    try {
      const tokens = await authService.login(email, password);
      return res.json(tokens);
    } catch (err) {
      if (err instanceof InvalidCredentialsError) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "internal_error" });
    }
  });

  app.get("/auth/me", authenticate(authService), (req: AuthenticatedRequest, res) => {
    return res.json(req.user);
  });

  // Example of a role-gated route other services can mirror.
  app.get(
    "/admin/ping",
    authenticate(authService),
    requireRole("ADMIN"),
    (_req, res) => res.json({ pong: true })
  );

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
  const JWT_SECRET = process.env.JWT_SECRET ?? "dev-secret-change-me";
  buildApp(JWT_SECRET).listen(PORT, () => {
    console.log(`Identity Service listening on :${PORT}`);
  });
}
