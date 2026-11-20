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
- **`ws`** (server and client; `import WebSocket, { WebSocketServer } from 'ws'`; types in `@types/ws`), **`commander`**, **`zod`** (in use since Step 4). **vitest** is installed in Step 8, not yet.
- zod API used is the subset common to v3 and v4: `z.strictObject`, `z.literal`, `z.discriminatedUnion`, `.safeParse`, `z.infer`. Check the installed version with `npm ls zod` if a type error appears.
- Decision: `ws` on the client too, not Node's global `WebSocket` (one API both sides, ping/pong, `maxPayload` control).
- Exact installed versions were not pinned or verified by Claude.
- No NestJS: plain Node keeps the WebSocket concepts visible.

## Current layout (Steps 1 to 3 done, Step 4 part 1 done)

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
                         validates URL with new URL() and ws:/wss: check, creates ChatClient,
                         process.exitCode = await client.run(); errors print "[connect] ..." and exit code 1)
    protocol.ts       (MAX_PAYLOAD_BYTES = 16 KiB, MAX_TEXT_LENGTH = 2000;
                       clientMessageSchema: strictObject { type: "message", text: trimmed string 1..2000 };
                       serverEnvelopeSchema: discriminatedUnion on `type`: "message" { from, text, ts:int } | "error" { message };
                       types ClientMessage, ServerEnvelope, DecodeResult<T> = { ok:true, value } | { ok:false, reason };
                       decodeWith(schema, data, isBinary) never throws: binary -> "Binary frames are not supported.",
                         bad JSON -> "Frame is not valid JSON.", schema failure -> "Message does not match the protocol."
                         (zod details are not sent to the peer);
                       exports decodeClientMessage, decodeServerEnvelope, encode (JSON.stringify); rawDataToString is private here)
    server.ts         (exports class BroadcastServer({ host, port });
                       clients: Map<WebSocket, ClientInfo { name }> (was a Set); guestCounter; start(): Promise<void>
                         (rejects if already running, resolves on 'listening', rejects on startup 'error', logs later errors);
                       WebSocketServer created with maxPayload = MAX_PAYLOAD_BYTES (oversize -> ws closes with 1009);
                       on 'connection': name = `guest-N`, add to map, log "[server] guest-N connected. Total clients: K";
                         'message' (wrapped in try/catch): decode -> on failure sendEnvelope(socket, { type:"error", message })
                           to the sender only and keep the connection; on success broadcast { type:"message", from:name, text, ts: Date.now() };
                         'close' and 'error': delete from map + log (name captured in the closure);
                       private sendEnvelope / broadcast (encode once, loop over clients.keys()) / send (OPEN check, callback + try/catch);
                       broadcast goes to everyone including the sender;
                       no stop()/close() yet, no heartbeat, no backpressure policy, no real names)
    client.ts         (exports class ChatClient({ url, name }); run(): Promise<number> resolves with exit code, never rejects, single use;
                         flags opened / closingByUser / settled; finish() guarded by settled;
                       readline created after 'open' (prompt "> "); line -> trim, ignore empty, reject text longer than
                         MAX_TEXT_LENGTH locally, check OPEN, send encode({ type:"message", text });
                       'message' -> decodeServerEnvelope; invalid -> "[client] Ignored invalid frame from server: <reason>";
                         message -> print(`${from}: ${text}`); error -> print(`[server error] ${message}`);
                       print() clears the current line, logs, then rl.prompt(true);
                       rl 'SIGINT' and 'close' -> closeByUser(): socket.close(1000) + 2 s terminate() fallback;
                       'error' before open -> "[client] Could not connect to <url>: <msg>", exit 1; after open -> logged only;
                       'close': before open exit 1; by user "[client] Disconnected." exit 0; otherwise
                         "[client] Server closed the connection (code N)." exit 1;
                       `name` is stored but NOT sent to the server yet (used in part 2); the connected log no longer prints it)
```

Planned for later steps: `config.ts`, `logger.ts`, `test/`.

## Roadmap

| Step | Focus                                                                                                            | Status                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 1    | Project setup: TS ESM, git, CLI skeleton with `start`/`connect` stubs, `npm link`                                | **DONE**                                         |
| 2    | Server core: WebSocket server, client set, broadcast to all, remove on close, per-socket error handling          | **DONE**                                         |
| 3    | Client: `connect` command, readline input, print incoming, clean exit codes                                      | **DONE**                                         |
| 4    | Protocol and robustness (in parts, see below)                                                                    | **IN PROGRESS: part 1 DONE, parts 2 and 3 TODO** |
| 5    | Shutdown and resilience: SIGINT/SIGTERM, close frames, drain, client reconnect with exponential backoff + jitter | TODO                                             |
| 6    | CLI options and config: `--port`, `--host`, `--name`, `--url`, env defaults, helpful errors                      | TODO                                             |
| 7    | Extensions (pick): message history for new joiners, token authentication, rooms, rate limiting per client        | TODO                                             |
| 8    | Quality: vitest integration tests with real sockets, project README, lint                                        | TODO                                             |

Step 4 parts:

- **Part 1 DONE** (commit: `feat: add JSON protocol with zod validation and payload limit`): JSON envelope, zod validation both sides, error envelopes to the sender, `maxPayload` 16 KiB, temporary server-assigned names `guest-N`, `Map` of clients, client prints `from`, temporary `name:` prefix removed. All tests passed (normal messages, garbage frames, binary frame, oversized frame -> close 1009, client-side length check).
- **Part 2 TODO (start here):** real names and join/leave notices.
- **Part 3 TODO:** heartbeat (ping/pong, drop dead clients) and a `bufferedAmount` backpressure policy.
- After the whole of Step 4 is tested: "How it all fits together" walkthrough (rule 14) and the final commit commands.

## Known loose ends (not bugs; scheduled)

- `--name` is accepted by the client but unused until part 2; all users show as `guest-N`.
- No join/leave notices yet (part 2), no heartbeat or backpressure (part 3), no server shutdown (Step 5). Ctrl+C on the server just kills the process (clients see close code 1006 and exit 1).
- A server-side socket `error` handler removes the client from the map but does not call `terminate()`; revisit in part 3 / Step 5.
- `.version('1.0.0')` in `cli.ts` differs from `package.json` version `0.1.0`; fix in Step 6.
- Client treats any server-initiated close as exit code 1 and does not reconnect (Step 5).
- Not verified from docs, only by tests: exact server-side `error` event wording/order on an oversized frame; readline `SIGINT`/`prompt(true)` behaviour.

## Lessons (workflow facts)

- `bin` points to **compiled** `dist/cli.js`, so run `npm run build` after any source change before testing the linked `broadcast-server` command. For quick tests use `npx tsx src/cli.ts <command>` or `npm run dev -- <command>`.
- Windows `npm link` creates a `broadcast-server.cmd` shim that needs `#!/usr/bin/env node` as the first line of `dist/cli.js`. If the command opens the file in an editor instead of running, check `Get-Content dist\cli.js -TotalCount 1`, then `npm run build` and `npm link` again (safe to repeat).
- `npm link` and `npm run build` are idempotent; `mkdir` on an existing folder fails.
- Server errors and logs appear in Terminal A (the terminal running `start`). Client messages appear in each client terminal.
- Test layout: Terminal A server, B and C clients, Terminal D for one-line Node scripts using `ws` (`node -e "const WebSocket=require('ws'); ..."`, run in the project folder) to send garbage, binary or oversized frames. Check exit codes with `$LASTEXITCODE` right after the command ends. Each new connection increments the `guest-N` number, so those tests are not idempotent in output.

## Design decisions to start with (change only with a reason)

- Broadcast goes to **all connected clients, including the sender**, with a `from` field, so every client sees the same server-ordered timeline; the client may style its own messages differently.
- Messages are **JSON text frames** with a typed envelope. Implemented types: `message` and `error`. To add in part 2: `join` and `leave` (server to client). Validated with zod on receive on both sides. Never trust client input; cap size with `maxPayload`; reject malformed frames without crashing (done in part 1).
- The server owns the live sockets (now a `Map` with per-client info); remove on `close` and on `error`; never throw out of an event handler (an uncaught exception kills every client).
- Check `readyState === OPEN` before sending; be aware of slow consumers (`bufferedAmount`) and decide a policy (skip, or terminate past a threshold) in part 3.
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
- `WebSocketServer` (`host`/`port`), `connection`/`message`/`close`/`error` events, `readyState === OPEN` check, start-up promise (resolve on `listening`, reject on startup `error`), `process.exitCode` for failure.
- Client side: single-result promise with a guarded `finish()`, `opened` flag, close handshake (`close(1000)` + terminate fallback), close code 1006 (no close frame), readline line handling and redrawing the prompt, exit codes via `process.exitCode = await ...`.
- Protocol: zod discriminated union and narrowing on `type`, result type instead of exceptions (`DecodeResult`), `maxPayload` at the transport (close 1009) vs the smaller application limit, `Map` instead of `Set` for per-client data, capturing the name in the connection closure.

## Gotchas carried over

- Saved files sometimes arrive truncated or altered: if TypeScript says a member is missing, ask me for the whole file.
- Prisma-style silent failures taught me to read the server terminal for the real error: always tell me where errors will appear (which terminal).
- Re-running a command twice can double an effect (in a chat app: send the same message twice); say so when a test is not idempotent.

## Next action for the new session

1. Greet me briefly and say I'm at **Step 4, part 2 (names and join/leave notices)**. Search the current docs first and say what is unverified: `ws` handling of the upgrade request (`wss.on('connection', (socket, request))`, `request.url`, `request.headers`), and, if choosing a handshake approach, `verifyClient`/`handleProtocols` only if needed (prefer not to use deprecated options; check). Check `npm ls zod` if schema changes cause type errors.
2. Decide and state in two lines the trade-off between sending the name (a) as a URL query parameter at connect time (validated during the connection event, one source of truth, no unauthenticated state, name visible in logs and URLs) and (b) as a first `hello` message after connect (more flexible, but the server must handle a "not yet named" state and ordering). Recommendation to start from: (a) query parameter, built by the client with `URL`/`searchParams` so an existing query in `--url` is preserved.
3. Give one substantial part: in `protocol.ts` add a name schema (trimmed, 1..24 chars, allowed characters, shared constant) and `join`/`leave` envelopes (`{ type, name, ts }`); in `server.ts` read and validate the name from `request.url`, fall back to `guest-N` or reject the connection with a close code and reason (state the choice), prevent duplicate names (state the policy), broadcast `join` to others on connect and `leave` on close (only if the socket had joined); in `client.ts` send the name in the connection URL, print join/leave notices, and show the assigned name on connect (so the unused `name` field finally becomes used); `cli.ts` only if it must change. Complete files for everything changed. Tests with Terminals A/B/C and exact expected output (including duplicate name, invalid name, Ctrl+C in a client gives the others a leave notice), a Key concepts block (rule 13), then STOP. Part 3 (heartbeat and backpressure) comes after I confirm part 2 passes.
