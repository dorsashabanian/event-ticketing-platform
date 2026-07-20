export interface ServiceRoute {
  pathPrefix: string;     // path prefix on the gateway
  target: string;         // base URL of the backend service
  stripPrefix?: boolean;  // if true, "/identity/auth/login" -> "/auth/login" on the target
}

/*
Maps public-facing gateway paths to internal service base URLs, one entry
per bounded context in the Component Diagram. 
 */
export function defaultRoutes(env: NodeJS.ProcessEnv = process.env): ServiceRoute[] {
  return [
    { pathPrefix: "/identity", target: env.IDENTITY_SERVICE_URL ?? "http://localhost:3000", stripPrefix: true },
    { pathPrefix: "/reservations", target: env.RESERVATION_SERVICE_URL ?? "http://localhost:3001", stripPrefix: false },
    { pathPrefix: "/catalog", target: env.CATALOG_SERVICE_URL ?? "http://localhost:3002", stripPrefix: true },
    { pathPrefix: "/billing", target: env.BILLING_SERVICE_URL ?? "http://localhost:3003", stripPrefix: true },
    { pathPrefix: "/tickets", target: env.TICKET_SERVICE_URL ?? "http://localhost:3004", stripPrefix: false },
    { pathPrefix: "/notifications", target: env.NOTIFICATION_SERVICE_URL ?? "http://localhost:3005", stripPrefix: true },
    { pathPrefix: "/waiting-room", target: env.WAITING_ROOM_SERVICE_URL ?? "http://localhost:3006", stripPrefix: true },
  ];
}
