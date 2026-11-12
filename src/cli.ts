#!/usr/bin/env node
import { Command } from "commander";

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
  .action((options: { port: string; host: string }) => {
    console.log(`[start] would listen on ${options.host}:${options.port}`);
  });

program
  .command("connect")
  .description("Connect to a broadcast server as a client")
  .option("-u, --url <url>", "server url", "ws://127.0.0.1:8080")
  .option("-n, --name <name>", "display name", "anonymous")
  .action((options: { name: string; url: string }) => {
    console.log(
      `[connect] would connect to ${options.url} as "${options.name}"`,
    );
  });

program.parse();
