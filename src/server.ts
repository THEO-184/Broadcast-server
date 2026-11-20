import WebSocket, { WebSocketServer } from "ws";
import {
  MAX_PAYLOAD_BYTES,
  decodeClientMessage,
  encode,
  type ServerEnvelope,
} from "./protocol.js";

interface BroadCastServerOptions {
  host: string;
  port: number;
}

interface ClientInfo {
  name: string;
}

export class BroadcastServer {
  private readonly clients = new Map<WebSocket, ClientInfo>();
  private readonly host: string;
  private readonly port: number;
  private wss: WebSocketServer | undefined;
  private guestCounter = 0;

  constructor(options: BroadCastServerOptions) {
    this.host = options.host;
    this.port = options.port;
  }

  start(): Promise<void> {
    if (this.wss) {
      return Promise.reject(new Error("Server is already running"));
    }

    const wss = new WebSocketServer({
      host: this.host,
      port: this.port,
      maxPayload: MAX_PAYLOAD_BYTES,
    });

    this.wss = wss;

    wss.on("connection", (socket) => {
      this.guestCounter += 1;
      const name = `guest-${this.guestCounter}`;
      this.clients.set(socket, { name });
      console.log(
        `[server] ${name} connected. Total clients: ${this.clients.size}`,
      );
      socket.on("message", (data, isBinary) => {
        try {
          const decoded = decodeClientMessage(data, isBinary);

          if (!decoded.ok) {
            this.sendEnvelope(socket, {
              type: "error",
              message: decoded.reason,
            });
            return;
          }

          this.broadcast({
            type: "message",
            from: name,
            text: decoded.value.text,
            ts: Date.now(),
          });
        } catch (error) {
          console.error(
            `[server] Unexpected error handling message from ${name}:`,
            error,
          );
        }
      });

      socket.on("close", () => {
        this.clients.delete(socket);

        console.log(
          `[server] ${name} disconnected. Total clients: ${this.clients.size}`,
        );
      });

      socket.on("error", (err) => {
        this.clients.delete(socket);
        console.error(`[server] ${name} error: ${err.message}`);
      });
    });

    return new Promise((resolve, reject) => {
      let listening = false;

      wss.on("listening", () => {
        listening = true;
        resolve();
      });

      wss.on("error", (error) => {
        if (!listening) {
          reject(error);
          return;
        }

        console.error("[server] WebSocket server error:", error.message);
      });
    });
  }

  private sendEnvelope(socket: WebSocket, envelope: ServerEnvelope) {
    this.send(socket, encode(envelope));
  }

  private broadcast(envelope: ServerEnvelope) {
    const payload = encode(envelope);

    for (const client of this.clients.keys()) {
      this.send(client, payload);
    }
  }

  private send(socket: WebSocket, payload: string) {
    if (socket.readyState !== WebSocket.OPEN) {
      return;
    }

    try {
      socket.send(payload, (error) => {
        if (error) {
          console.error("[server] Failed to send message:", error.message);
        }
      });
    } catch (error) {
      console.error("[server] Unexpected send error:", error);
    }
  }
}
