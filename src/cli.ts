#!/usr/bin/env node
import { Command } from "commander";
import { ChatClient } from "./client.js";
import { BroadcastServer } from "./server.js";

const program = new Command();

program
  .name("broadcast-server")
  .description("WebSocket broadcast server and client")
  .version("1.0.0");

program
  .command("start")
  .description("start the broadcast server")
  .option("-p, --port <number>", " port to listen on", "8080")
  .option("-H, --host <host>", "host to bind", "127.0.0.1")
  .action(async (options: { port: string; host: string }) => {
    const port = Number(options.port);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      console.error("[start] Invalid port. Use a number between 1 and 65535.");
      process.exitCode = 1;
      return;
    }

    const server = new BroadcastServer({
      host: options.host,
      port,
    });

    try {
      await server.start();

      console.log(`[start] Server listening on ${options.host}:${port}`);
    } catch (error) {
      console.error(
        "[start] Failed to start server:",
        error instanceof Error ? error.message : error,
      );

      process.exitCode = 1;
    }
  });

program
  .command("connect")
  .description("Connect to a broadcast server as a client")
  .option("-u, --url <url>", "server url", "ws://127.0.0.1:8080")
  .option("-n, --name <name>", "display name", "anonymous")
  .action(async (options: { name: string; url: string }) => {
    const name = options.name.trim();
    if (name === "") {
      console.error("[connect] Name must not be empty.");
      process.exitCode = 1;
      return;
    }

    let parsed: URL;

    try {
      parsed = new URL(options.url);
    } catch {
      console.error(`[connect] Invalid URL: ${options.url}`);
      process.exitCode = 1;
      return;
    }

    if (parsed.protocol !== "ws:" && parsed.protocol !== "wss:") {
      console.error("[connect] URL must start with ws:// or wss://");
      process.exitCode = 1;
      return;
    }

    const client = new ChatClient({
      name: options.name,
      url: options.url,
    });

    process.exitCode = await client.run();
  });

program.parse();
