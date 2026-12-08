import type { IncomingMessage } from "node:http";
import WebSocket, { WebSocketServer } from "ws";
import {
  MAX_PAYLOAD_BYTES,
  NAME_RULES,
  decodeClientMessage,
  encode,
  nameSchema,
  type ServerEnvelope,
} from "./protocol.js";

interface BroadCastServerOptions {
  host: string;
  port: number;
}

interface ClientInfo {
  name: string;
}

type RequestedName =
  | { ok: true; name: string | undefined }
  | { ok: false; reason: string };

// Reads ?name=... from the handshake request. No name is allowed (guest name).
function readRequestedName(request: IncomingMessage): RequestedName {
  let values: string[];

  try {
    const url = new URL(request.url ?? "/", "ws://localhost");
    values = url.searchParams.getAll("name");
  } catch {
    return { ok: false, reason: NAME_RULES };
  }

  if (values.length === 0) {
    return { ok: true, name: undefined };
  }

  const parsed = nameSchema.safeParse(values[0]);

  if (values.length > 1 || !parsed.success) {
    return { ok: false, reason: NAME_RULES };
  }

  return { ok: true, name: parsed.data };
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

    wss.on("connection", (socket, request) => {
      // Registered first so even a rejected socket can never crash the process.
      socket.on("error", (err) => {
        const who = this.clients.get(socket)?.name ?? "unjoined client";
        console.error(`[server] ${who} error: ${err.message}`);
        this.removeClient(socket);
      });

      socket.on("close", () => {
        this.removeClient(socket);
      });

      const requested = readRequestedName(request);

      if (!requested.ok) {
        console.log(`[server] Rejected connection: ${requested.reason}`);
        socket.close(1008, requested.reason);
        return;
      }

      const name = requested.name ?? this.nextGuestName();

      if (this.isNameTaken(name)) {
        console.log(
          `[server] Rejected connection: "${name}" is already in use`,
        );
        socket.close(1008, "Name already in use.");
        return;
      }

      this.clients.set(socket, { name });

      console.log(
        `[server] ${name} connected. Total clients: ${this.clients.size}`,
      );

      this.sendEnvelope(socket, {
        type: "welcome",
        name,
        users: this.userNames(),
      });

      this.broadcast({ type: "join", name, ts: Date.now() }, socket);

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

  // Safe to call more than once (error and close can both fire).
  private removeClient(socket: WebSocket) {
    const info = this.clients.get(socket);

    if (!info) {
      return;
    }

    this.clients.delete(socket);

    console.log(
      `[server] ${info.name} disconnected. Total clients: ${this.clients.size}`,
    );

    this.broadcast({ type: "leave", name: info.name, ts: Date.now() });
  }

  private isNameTaken(name: string): boolean {
    const wanted = name.toLowerCase();

    for (const info of this.clients.values()) {
      if (info.name.toLowerCase() === wanted) {
        return true;
      }
    }

    return false;
  }

  private nextGuestName(): string {
    let name: string;

    do {
      this.guestCounter += 1;
      name = `guest-${this.guestCounter}`;
    } while (this.isNameTaken(name));

    return name;
  }

  private userNames(): string[] {
    return Array.from(this.clients.values(), (info) => info.name);
  }

  private sendEnvelope(socket: WebSocket, envelope: ServerEnvelope) {
    this.send(socket, encode(envelope));
  }

  private broadcast(envelope: ServerEnvelope, except?: WebSocket) {
    const payload = encode(envelope);

    for (const client of this.clients.keys()) {
      if (client === except) {
        continue;
      }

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
