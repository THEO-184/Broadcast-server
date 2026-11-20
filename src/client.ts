import * as readline from "node:readline";
import WebSocket, { type RawData } from "ws";
import { MAX_TEXT_LENGTH, decodeServerEnvelope, encode } from "./protocol.js";

interface ChatClientOptions {
  url: string;
  name: string;
}

function rawDataToString(data: RawData): string {
  if (Buffer.isBuffer(data)) {
    return data.toString("utf8");
  }

  if (Array.isArray(data)) {
    return Buffer.concat(data).toString("utf8");
  }

  return Buffer.from(data).toString("utf8");
}

export class ChatClient {
  private readonly url: string;
  // Not sent to the server yet; used from part 2 (join/leave notices).
  private readonly name: string;

  constructor(options: ChatClientOptions) {
    this.url = options.url;
    this.name = options.name;
  }

  // Runs one session. Resolves with the process exit code and never rejects.
  // Single use: create a new ChatCl

  run(): Promise<number> {
    return new Promise((resolve) => {
      const socket = new WebSocket(this.url);

      let rl: readline.Interface | undefined;
      let opened = false;
      let closingByUser = false;
      let settled = false;
      let forceTimer: ReturnType<typeof setTimeout> | undefined;

      function finish(code: number) {
        if (settled) return;
        settled = true;

        if (forceTimer) {
          clearTimeout(forceTimer);
        }

        rl?.close();
        resolve(code);
      }

      // Print without corrupting a line the user is typing.-
      function print(text: string) {
        if (rl) {
          readline.clearLine(process.stdout, 0);
          readline.cursorTo(process.stdout, 0);
        }
        console.log(text);
        rl?.prompt(true);
      }

      function closeByUser() {
        if (closingByUser || settled) {
          return;
        }

        closingByUser = true;

        if (socket.readyState === WebSocket.OPEN) {
          socket.close(100);
        }

        // If the server never answers the close frame, drop the connection.

        forceTimer = setTimeout(() => {
          socket.terminate();
        }, 2000);
      }

      socket.on("open", () => {
        opened = true;
        console.log(`[client] Connected to ${this.url} as ${this.name}`);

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

        if (envelope.type === "message") {
          print(`${envelope.from}: ${envelope.text}`);
          return;
        }

        print(`[server error] ${envelope.message}`);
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

      socket.on("close", (code) => {
        if (!opened) {
          finish(1);
          return;
        }

        if (closingByUser) {
          console.log("[client] Disconnected.");
          finish(0);
          return;
        }

        console.log(`[client] Server closed the connection (code ${code}).`);
        finish(1);
      });
    });
  }
}
