import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { RateLimiter } from "./RateLimiter";

export interface GatewayRequest extends Request {
  user?: { id: string; email: string; role: string };
}
/*
Public (method, path-prefix) pairs that never require a valid JWT
this must be method-aware — "/catalog/events" is public for reads but writes 
must stay protected so only authenticated ADMIN/ORGANIZER callers can create events or venues
*/
const PUBLIC_ROUTES: { method: string; prefix: string }[] = [
  { method: "GET", prefix: "/health" },
  { method: "POST", prefix: "/identity/auth/register" },
  { method: "POST", prefix: "/identity/auth/login" },
  { method: "GET", prefix: "/catalog/events" },
  { method: "GET", prefix: "/catalog/venues" },
];

function isPublicPath(method: string, path: string): boolean {
  return PUBLIC_ROUTES.some(
    (route) => route.method === method && (path === route.prefix || path.startsWith(route.prefix))
  );
}

/* 
Terminates authentication once, at the edge, so downstream services don't
each need their own JWT verification. Downstream services trust the
`x-user-id` / `x-user-role` headers the gateway injects.
*/

export function authGuard(jwtSecret: string) {
  return (req: GatewayRequest, res: Response, next: NextFunction) => {
    if (isPublicPath(req.method, req.path)) return next();

    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      return res.status(401).json({ error: "missing_token" });
    }
    try {
      const payload = jwt.verify(header.slice("Bearer ".length), jwtSecret) as {
        sub: string; email: string; role: string;
      };
      req.user = { id: payload.sub, email: payload.email, role: payload.role };
      req.headers["x-user-id"] = payload.sub;
      req.headers["x-user-role"] = payload.role;
      next();
    } catch {
      return res.status(401).json({ error: "invalid_or_expired_token" });
    }
  };
}

/*
Applies a token-bucket limit keyed by authenticated user id when
available, falling back to source IP for anonymous traffic
*/
export function rateLimit(limiter: RateLimiter) {
  return (req: GatewayRequest, res: Response, next: NextFunction) => {
    const key = req.user?.id ?? req.ip ?? "anonymous";
    if (!limiter.tryConsume(key)) {
      return res.status(429).json({ error: "rate_limited", retryAfterMs: 1000 });
    }
    next();
  };
}
