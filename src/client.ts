import * as readline from "node:readline";
import WebSocket from "ws";
import { MAX_TEXT_LENGTH, decodeServerEnvelope, encode } from "./protocol.js";

interface ChatClientOptions {
  url: string;
  // Omit to let the server assign a guest name.
  name?: string | undefined;
}

export class ChatClient {
  private readonly url: string;
  private readonly name: string | undefined;

  constructor(options: ChatClientOptions) {
    this.url = options.url;
    this.name = options.name;
  }

  // Runs one session. Resolves with the process exit code and never rejects.
  // Single use: create a new ChatClient for another session.
  run(): Promise<number> {
    return new Promise((resolve) => {
      // The name travels in the handshake URL; an existing query is preserved.
      const target = new URL(this.url);

      if (this.name !== undefined) {
        target.searchParams.set("name", this.name);
      }

      const socket = new WebSocket(target.toString());

      let rl: readline.Interface | undefined;
      let opened = false;
      let closingByUser = false;
      let settled = false;
      let forceTimer: ReturnType<typeof setTimeout> | undefined;

      const finish = (code: number) => {
        if (settled) {
          return;
        }

        settled = true;

        if (forceTimer) {
          clearTimeout(forceTimer);
        }

        rl?.close();
        resolve(code);
      };

      // Print without corrupting a line the user is typing.
      const print = (text: string) => {
        if (rl) {
          readline.clearLine(process.stdout, 0);
          readline.cursorTo(process.stdout, 0);
        }

        console.log(text);
        rl?.prompt(true);
      };

      const closeByUser = () => {
        if (closingByUser || settled) {
          return;
        }

        closingByUser = true;

        if (socket.readyState === WebSocket.OPEN) {
          socket.close(1000);
        }

        // If the server never answers the close frame, drop the connection.
        forceTimer = setTimeout(() => {
          socket.terminate();
        }, 2000);
      };

      socket.on("open", () => {
        opened = true;
        console.log(`[client] Connected to ${this.url}`);

        rl = readline.createInterface({
          input: process.stdin,
          output: process.stdout,
          prompt: "> ",
        });

        rl.on("line", (line) => {
          const text = line.trim();

          if (text === "") {
            rl?.prompt();
            return;
          }

          if (text.length > MAX_TEXT_LENGTH) {
            print(
              `[client] Message too long (${text.length} characters, max ${MAX_TEXT_LENGTH}).`,
            );
            return;
          }

          if (socket.readyState !== WebSocket.OPEN) {
            print("[client] Not connected; message not sent.");
            return;
          }

          socket.send(encode({ type: "message", text }), (error) => {
            if (error) {
              print(`[client] Send failed: ${error.message}`);
            }
          });
        });

        rl.on("SIGINT", () => {
          rl?.close();
        });

        rl.on("close", closeByUser);

        rl.prompt();
      });

      socket.on("message", (data, isBinary) => {
        const decoded = decodeServerEnvelope(data, isBinary);

        if (!decoded.ok) {
          print(
            `[client] Ignored invalid frame from server: ${decoded.reason}`,
          );
          return;
        }

        const envelope = decoded.value;

        switch (envelope.type) {
          case "message":
            print(`${envelope.from}: ${envelope.text}`);
            break;
          case "join":
            print(`* ${envelope.name} joined`);
            break;
          case "leave":
            print(`* ${envelope.name} left`);
            break;
          case "welcome":
            print(
              `* You are ${envelope.name}. Online: ${envelope.users.join(", ")}`,
            );
            break;
          case "error":
            print(`[server error] ${envelope.message}`);
            break;
        }
      });

      socket.on("error", (error) => {
        if (!opened) {
          console.error(
            `[client] Could not connect to ${this.url}: ${error.message}`,
          );
          finish(1);
          return;
        }

        console.error(`[client] Connection error: ${error.message}`);
      });

      socket.on("close", (code, reason) => {
        if (!opened) {
          finish(1);
          return;
        }

        if (closingByUser) {
          console.log("[client] Disconnected.");
          finish(0);
          return;
        }

        const detail = reason.toString("utf8");
        const suffix = detail === "" ? "" : `: ${detail}`;

        console.log(
          `[client] Server closed the connection (code ${code}${suffix}).`,
        );
        finish(1);
      });
    });
  }
}
