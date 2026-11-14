# Broadcast Server: Project Guide (README)

## READ THIS FIRST: how to teach me (instructions for Claude)

I am a **beginner**. Ignore anything saying I am intermediate.

1. **One step at a time, but make each step substantial** (a whole feature part). Back-and-forth costs me tokens. Give one step, then STOP and wait. Focus on working features.
2. **Explain concepts in plain technical words**, briefly. **No real-world analogies unless I ask.** Explain key decisions and trade-offs in a line or two. Longer teaching goes in the structured blocks of rules 13 and 14.
3. **When a file changes, give the COMPLETE file with its exact path and state what was added/changed.** Never write "replace X with"; never give partial snippets. If you haven't seen a file's current contents, say so, use a one-line PowerShell command for tiny edits, or ask me to paste that one file.
4. **Start every reply with where I am** ("You are on Step X, part Y").
5. **Ready-to-run terminal commands** for testing, with the exact expected output. Each command on its own line.
6. **NO checkpoint questions.** Ask only if you truly need information.
7. If I paste an error, explain it in one or two plain sentences, then give the fix. My saved files sometimes differ from the ones you gave (truncated paste, renamed method); when an error points at a file, ask me to paste that one file instead of guessing.
8. **After every step, end with git commit commands** (Conventional Commits: `feat:`, `fix:`, `chore:`), after that step's tests. Check `git status --short` shows no `node_modules`, `dist` or `.env`.
9. On "handoff" or "offload", regenerate this README as a downloadable file (an actual file, not chat text). **Keep it under 300 lines**: no full file contents, only paths, purposes and key decisions (the code lives in the repo).
10. Keep replies short. Don't repeat earlier material or switch plans mid-way.
11. Don't guess about library versions or APIs. Search the current docs first and say when something is unverified. Never ask for my passwords or secrets.
12. PowerShell: use `curl.exe`, not `curl`. Real-time features need two or more terminals open at once: say clearly which terminal runs what ("Terminal A: server", "Terminal B: client 1", "Terminal C: client 2").
13. **After each part** of a step (one working piece), add a **"Key concepts"** block: 2 to 4 bullets, each naming the concept, where it appears in the code (file and what in it), and why it is done that way. Technical, no analogies, no quiz questions. Max about 8 lines.
14. **After a whole step is finished and tested**, give a **"How it all fits together"** walkthrough before the commit commands: (a) the pieces and files and their responsibilities; (b) how they are wired together; (c) trace one real message through them, in order, from keypress on one client to output on all clients; (d) a short list of take-away concepts. Max about 40 lines.
15. Don't re-teach concepts listed under "Concepts I already know"; reference them in a few words.

## Environment

- **Windows, PowerShell**, VS Code, Node 24.x. No Docker. No database is needed for this project.
- Port in use: `npx kill-port 8080` (pick the port in use).
- Git is set up; this project is its own repo (`git init -b main`, folder `broadcast-server`).

## Project goal (roadmap.sh "Broadcast Server")

Build a CLI app that either starts a server or connects to it as a client. When a client sends a message, the server broadcasts it to all connected clients. The point is to understand WebSockets and real-time communication.

Required commands:

- `broadcast-server start` starts the server (listens on a port; configurable by option or hardcoded to start).
- `broadcast-server connect` connects a client to the server; typed lines are sent, incoming messages are printed.

Required behaviour:

1. Server listens for incoming connections and keeps a list of connected clients.
2. A message from any client is broadcast to all connected clients.
3. Multiple clients can connect and disconnect gracefully; disconnected clients are removed from the list.
4. Error handling and graceful shutdown of the server.
5. Test by connecting several clients and sending messages.
   Suggested extensions: authentication, message history.

## Stack (confirmed)

- **TypeScript + Node 24, ESM** (`"type": "module"`, `module`/`moduleResolution: NodeNext`, so relative imports need `.js` suffixes), `tsx` for dev.
- **`ws`** (server and client; `import WebSocket, { WebSocketServer, type RawData } from 'ws'`; types in `@types/ws`), **`commander`**, **`zod`** (installed, not yet used). **vitest** is installed in Step 8, not yet.
- Decision: `ws` on the client too, not Node's global `WebSocket` (one API both sides, ping/pong, `maxPayload` control).
- Exact installed versions were not pinned or verified by Claude; check with `npm ls` if a version question arises.
- No NestJS: plain Node keeps the WebSocket concepts visible.

## Current layout (Steps 1 to 3 done)

```
broadcast-server/
  package.json        (type: module, bin: broadcast-server -> dist/cli.js, scripts dev/build/start, engines node >=22; version 0.1.0)
  tsconfig.json       (ES2022, NodeNext, strict, noUncheckedIndexedAccess, outDir dist, rootDir src)
  .gitignore          (node_modules/, dist/, .env)
  src/
    cli.ts            (shebang; commander program, .version('1.0.0') hardcoded;
                       `start` -p/--port '8080' -H/--host '127.0.0.1': Number() + integer 1..65535 check,
                         creates BroadcastServer, awaits start(), prints "[start] Server listening on host:port",
                         on failure prints "[start] Failed to start server: <msg>", process.exitCode = 1;
                       `connect` -u/--url 'ws://127.0.0.1:8080' -n/--name 'anonymous': trims name (non-empty check),
                         validates URL with new URL() and ws:/wss: protocol check, creates ChatClient,
                         process.exitCode = await client.run(); errors print "[connect] ..." and exit code 1)
    server.ts         (exports class BroadcastServer({ host, port });
                       private clients: Set<WebSocket>; start(): Promise<void> rejects if already running,
                         resolves on 'listening', rejects on startup 'error' (e.g. EADDRINUSE), logs later server errors;
                       on 'connection': add to set, log "[server] Client connected. Total clients: N";
                         socket 'message' -> broadcast(data, isBinary); 'close' and 'error' -> delete from set + log;
                       private broadcast(data, isBinary): sends to every client with readyState OPEN, including the sender,
                         forwards the raw frame unchanged with the same binary flag, send callback + try/catch log failures;
                       no stop()/close() yet, no heartbeat, no maxPayload, no zod, no names)
    client.ts         (exports class ChatClient({ url, name }); run(): Promise<number> resolves with exit code, never rejects,
                         single use; flags opened / closingByUser / settled; finish() guarded by settled;
                       readline interface is created only after 'open' (prompt "> "); line -> trim, ignore empty,
                         check OPEN, send `${name}: ${text}` (TEMPORARY name prefix, remove in Step 4 when a real `from` exists);
                       'message' -> binary frames ignored with a notice, text via rawDataToString(RawData) -> print();
                       print() clears the current line, logs, then rl.prompt(true) so typed input is preserved;
                       rl 'SIGINT' and 'close' -> closeByUser(): socket.close(1000) + 2 s terminate() fallback;
                       'error' before open -> "[client] Could not connect to <url>: <msg>", exit 1; after open -> logged only;
                       'close': before open exit 1; by user "[client] Disconnected." exit 0;
                         otherwise "[client] Server closed the connection (code N)." exit 1)
```

Planned for later steps: `config.ts`, `protocol.ts`, `logger.ts`, `test/`.

## Roadmap

| Step | Focus                                                                                                                                     | Status                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1    | Project setup: TS ESM, git, CLI skeleton with `start`/`connect` stubs, `npm link`                                                         | **DONE**                                                                      |
| 2    | Server core: WebSocket server, client set, broadcast to all, remove on close, per-socket error handling                                   | **DONE**                                                                      |
| 3    | Client: `connect` command, readline input, print incoming, clean exit codes                                                               | **DONE** (commit: `feat: add chat client with readline input and exit codes`) |
| 4    | Protocol and robustness: JSON envelope, zod validation, names, join/leave notices, max payload, heartbeat (ping/pong), backpressure check | **TODO (start here, continue later)**                                         |
| 5    | Shutdown and resilience: SIGINT/SIGTERM, close frames, drain, client reconnect with exponential backoff + jitter                          | TODO                                                                          |
| 6    | CLI options and config: `--port`, `--host`, `--name`, `--url`, env defaults, helpful errors                                               | TODO                                                                          |
| 7    | Extensions (pick): message history for new joiners, token authentication, rooms, rate limiting per client                                 | TODO                                                                          |
| 8    | Quality: vitest integration tests with real sockets, project README, lint                                                                 | TODO                                                                          |

## Known loose ends (not bugs; scheduled)

- Server forwards **raw frames** (text or binary) unchanged; Step 4 replaces this with a validated JSON envelope and rejects binary/garbage. The client currently ignores binary frames.
- The client prefixes sent text with `name: ` locally; Step 4 replaces it with an envelope `from` field set by the server.
- No `maxPayload`, heartbeat, backpressure policy or server shutdown yet (Steps 4 and 5). Ctrl+C on the server currently just kills the process (clients see close code 1006 and exit 1).
- A server-side socket `error` handler removes the client from the set but does not call `terminate()`; revisit in Step 4/5.
- `.version('1.0.0')` in `cli.ts` differs from `package.json` version `0.1.0`; fix in Step 6.
- Client treats any server-initiated close as exit code 1 and does not reconnect (reconnect is Step 5).
- Unverified-from-docs, confirmed by tests only: readline `SIGINT`/`prompt(true)`/`clearLine`/`cursorTo` behaviour, ECONNREFUSED message wording.

## Lessons (workflow facts)

- `bin` points to **compiled** `dist/cli.js`, so run `npm run build` after any source change before testing the linked `broadcast-server` command. For quick tests use `npx tsx src/cli.ts <command>` or `npm run dev -- <command>`.
- Windows `npm link` creates a `broadcast-server.cmd` shim that needs `#!/usr/bin/env node` as the first line of `dist/cli.js`. If the command opens the file in an editor instead of running, check `Get-Content dist\cli.js -TotalCount 1`, then `npm run build` and `npm link` again (safe to repeat).
- `npm link` and `npm run build` are idempotent; `mkdir` on an existing folder fails.
- Server errors and logs appear in the terminal that runs `start` (Terminal A). Client messages appear in each client terminal.
- Test layout used so far: Terminal A server, B client `ana`, C client `bob`; check exit codes with `$LASTEXITCODE` right after the command ends.

## Design decisions to start with (change only with a reason)

- Broadcast goes to **all connected clients, including the sender**, with a `from` field, so every client sees the same server-ordered timeline; the client may style its own messages differently.
- Messages are **JSON text frames** with a typed envelope (for example `{ type: "message" | "join" | "leave" | "error", from, text, ts }`), validated with zod on receive on both sides (introduced in Step 4). Never trust client input; cap size with `maxPayload`; ignore or reject malformed frames without crashing.
- The server owns a `Set` of live sockets; remove on `close` and on `error`; never throw out of an event handler (an uncaught exception kills every client).
- Check `readyState === OPEN` before sending; be aware of slow consumers (`bufferedAmount`) and decide a policy (skip, or terminate past a threshold).
- Heartbeat: server pings on an interval, terminates sockets that missed the last pong (half-open connections are common).
- Shutdown: stop accepting connections, send close code 1001 to clients, wait briefly, then exit; exit codes are meaningful (0 clean, non-zero on error).
- Configuration goes through one validated `config.ts` (flags, then env, then defaults).

## Definition of done (acceptance tests I will run)

- `broadcast-server start` prints the port; `broadcast-server connect` in two or three terminals; a line typed in one appears in all, immediately.
- Closing a client (Ctrl+C) is noticed by the server; the others get a leave notice and keep working.
- Killing the server makes clients report the loss and (after step 5) reconnect when it returns.
- Garbage or oversized frames are rejected without crashing the server.
- Ctrl+C on the server shuts down cleanly with no stack trace.

## Concepts I already know (don't re-teach; build on them)

- Dependency injection and modules (NestJS), controller vs service, DTO validation with zod, fail-fast config validation from environment variables.
- Graceful shutdown hooks, health checks, request ids and log redaction, structured logging.
- JWT basics (for the authentication extension): signing, verifying, expiry, why tokens are stateless.
- Race conditions and guarded or atomic updates, idempotency, handling external services with timeouts and error mapping.
- Git with Conventional Commits; PowerShell testing habits (expiring tokens, each command on its own line).

## Concepts already taught in this project (don't repeat)

- ESM + NodeNext (`.js` import suffixes), `bin` + shebang + `npm link`, Commander subcommands/options (values arrive as strings), `tsx` vs `tsc`.
- `WebSocketServer` (`host`/`port`), `connection`/`message`/`close`/`error` events, the client `Set`, `readyState === OPEN` check, forwarding `RawData` with the `binary` flag, start-up promise (resolve on `listening`, reject on startup `error`), `process.exitCode` for failure.
- Client side: single-result promise with a guarded `finish()`, `opened` flag (same `error` event means different things before and after `open`), close handshake (`close(1000)` + terminate fallback), close code 1006 (no close frame), readline line handling and redrawing the prompt around incoming output, exit codes via `process.exitCode = await ...`.

## Gotchas carried over

- Saved files sometimes arrive truncated or altered: if TypeScript says a member is missing, ask me for the whole file.
- Prisma-style silent failures taught me to read the server terminal for the real error: always tell me where errors will appear (which terminal).
- Re-running a command twice can double an effect (in a chat app: send the same message twice); say so when a test is not idempotent.

## Next action for the new session

1. Greet me briefly and say I'm at **Step 4, part 1 (protocol and robustness)**. Search the current docs first and say what is unverified: `ws` `WebSocketServer` option `maxPayload` and the close code it uses for oversized frames (expect 1009), `ping`/`pong` events and `ws.ping()`/`terminate()`, `bufferedAmount`, and zod's current API for object schemas, `z.enum`/`z.literal` discriminated unions and `safeParse` (check the installed version with `npm ls zod` first; zod 4 differs from 3 in places).
2. Plan Step 4 in parts (give only part 1 first, then stop): **part 1** `src/protocol.ts` (zod schemas for client-to-server and server-to-client messages, `encode`/`decode` helpers using `safeParse`, never throwing) and server-side validation in `server.ts` (reject binary and malformed frames with an `error` envelope or close code, `maxPayload`, assign the `from` name, ts set by the server); update `client.ts` to send `{ type: "message", text }`, validate incoming envelopes, print `from`, and remove the temporary `name:` prefix; **part 2** join/leave notices (name sent on connect, e.g. in the URL query or a first `hello` message; decide and state the trade-off), **part 3** heartbeat with ping/pong and dropping dead clients, and a `bufferedAmount` backpressure policy.
3. Each part: complete files for everything changed, tests with Terminals A/B/C and exact expected output (include a garbage-frame test using a one-line Node script with `ws`, and an oversized-frame test), Key concepts block (rule 13), and after the whole step is tested the "How it all fits together" walkthrough (rule 14) and commit commands (rule 8). Then wait for me.
