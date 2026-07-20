import { Request, Response, NextFunction } from "express";
import { AuthService } from "./AuthService";
import { Role } from "./types";

export interface AuthenticatedRequest extends Request {
  user?: { id: string; email: string; role: Role };
}

// Verifies the JWT in the Authorization header and attaches the user to req
export function authenticate(authService: AuthService) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      return res.status(401).json({ error: "missing_token" });
    }
    try {
      const payload = authService.verifyToken(header.slice("Bearer ".length));
      req.user = { id: payload.sub, email: payload.email, role: payload.role };
      next();
    } catch {
      return res.status(401).json({ error: "invalid_or_expired_token" });
    }
  };
}

// Role-based access control — separates buyers from organizers and admins
export function requireRole(...allowed: Role[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: "unauthenticated" });
    if (!allowed.includes(req.user.role)) {
      return res.status(403).json({ error: "forbidden", requiredRoles: allowed });
    }
    next();
  };
}
