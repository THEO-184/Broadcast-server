import WebSocket, { WebSocketServer, type RawData } from "ws";

interface BroadCastServerOptions {
  host: string;
  port: number;
}

export class BroadcastServer {
  private readonly clients = new Set<WebSocket>();
  private readonly host: string;
  private readonly port: number;
  private wss: WebSocketServer | undefined;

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
    });

    this.wss = wss;

    wss.on("connection", (socket) => {
      this.clients.add(socket);

      console.log(
        `[server] Client connected. Total clients: ${this.clients.size}`,
      );

      socket.on("message", (data, isBinary) => {
        this.broadcast(data, isBinary);
      });

      socket.on("close", () => {
        this.clients.delete(socket);

        console.log(
          `[server] Client disconnected. Total clients: ${this.clients.size}`,
        );
      });

      socket.on("error", (err) => {
        this.clients.delete(socket);
        console.error(`[server] Client error: ${err.message}`);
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

  private broadcast(data: RawData, isBinary: boolean) {
    for (const client of this.clients) {
      if (client.readyState !== WebSocket.OPEN) {
        continue;
      }

      try {
        client.send(data, { binary: isBinary }, (error) => {
          if (error) {
            console.error("[server] Failed to send message:", error.message);
          }
        });
      } catch (error) {
        console.error("[server] Unexpected broadcast error:", error);
      }
    }
  }
}
