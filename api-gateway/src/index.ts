import express from "express";
import { randomUUID } from "crypto";
import { createProxyMiddleware } from "http-proxy-middleware";
import { authGuard, rateLimit } from "./middleware";
import { RateLimiter } from "./RateLimiter";
import { ServiceRoute, defaultRoutes } from "./routes";

export function buildApp(jwtSecret: string, routes: ServiceRoute[], limiter: RateLimiter) {
  const app = express();

  app.use((req, res, next) => {
    const supplied = req.header("x-correlation-id");
    const correlationId = supplied && supplied.length <= 128 ? supplied : randomUUID();
    req.headers["x-correlation-id"] = correlationId;
    res.setHeader("x-correlation-id", correlationId);
    next();
  });

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  //Auth termination and rate limiting happen once, at the edge, before any proxying.
  app.use(authGuard(jwtSecret));
  app.use(rateLimit(limiter));

  for (const route of routes) {
    app.use(
      route.pathPrefix,
      createProxyMiddleware({
        target: route.target,
        changeOrigin: true,
        xfwd: true,
        pathRewrite: route.stripPrefix ? { [`^${route.pathPrefix}`]: "" } : undefined,
      })
    );
  }

  app.use((_req, res) => res.status(404).json({ error: "no_matching_route" }));

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT ? Number(process.env.PORT) : 8080;
  const JWT_SECRET = process.env.JWT_SECRET ?? "dev-secret-change-me";
  const limiter = new RateLimiter({
    capacity: Number(process.env.RATE_LIMIT_CAPACITY ?? 20),
    refillPerSecond: Number(process.env.RATE_LIMIT_REFILL_PER_SEC ?? 10),
  });

  buildApp(JWT_SECRET, defaultRoutes(), limiter).listen(PORT, () => {
    console.log(`API Gateway listening on :${PORT}`);
  });
}
