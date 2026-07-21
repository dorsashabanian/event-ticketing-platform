import { WebSocketServer, WebSocket } from "ws";
import { Server as HttpServer } from "http";
import { StatusBroadcaster, StatusUpdate } from "./StatusBroadcaster";

interface SubscribeMessage {
  type: "subscribe";
  reservationId: string;
}


// Implements "Real-Time Status Updates and Ticket Issuance"
export function attachStatusWebSocketServer(httpServer: HttpServer, broadcaster: StatusBroadcaster): WebSocketServer {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws/reservations" });

  wss.on("connection", (socket: WebSocket) => {
    const unsubscribers: (() => void)[] = [];

    socket.on("message", (raw) => {
      let message: SubscribeMessage;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        socket.send(JSON.stringify({ type: "error", error: "invalid_json" }));
        return;
      }

      if (message.type === "subscribe" && message.reservationId) {
        const unsubscribe = broadcaster.onReservationStatusChange(message.reservationId, (update: StatusUpdate) => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "status", ...update }));
          }
        });
        unsubscribers.push(unsubscribe);
        socket.send(JSON.stringify({ type: "subscribed", reservationId: message.reservationId }));
      }
    });

    socket.on("close", () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    });
  });

  return wss;
}
