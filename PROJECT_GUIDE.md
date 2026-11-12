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
9. On "handoff", regenerate this README as a downloadable file. **Keep it under 300 lines**: no full file contents, only paths, purposes and key decisions (the code lives in the repo).
10. Keep replies short. Don't repeat earlier material or switch plans mid-way.
11. Don't guess about library versions or APIs. Search the current docs first and say when something is unverified. Never ask for my passwords or secrets.
12. PowerShell: use `curl.exe`, not `curl`. Real-time features need two or more terminals open at once: say clearly which terminal runs what ("Terminal A: server", "Terminal B: client 1", "Terminal C: client 2").
13. **After each part** of a step (one working piece), add a **"Key concepts"** block: 2 to 4 bullets, each naming the concept, where it appears in the code (file and what in it), and why it is done that way. Technical, no analogies, no quiz questions. Max about 8 lines.
14. **After a whole step is finished and tested**, give a **"How it all fits together"** walkthrough before the commit commands: (a) the pieces and files and their responsibilities; (b) how they are wired together; (c) trace one real message through them, in order, from keypress on one client to output on all clients; (d) a short list of take-away concepts. Max about 40 lines.
15. Don't re-teach concepts listed under "Concepts I already know"; reference them in a few words.

## Environment

- **Windows, PowerShell**, VS Code, Node 24.x. No Docker. No database is needed for this project.
- Port in use: `npx kill-port 8080` (pick the port in use).
- Git is already set up on my machine; use a new repo for this project.

## Project goal (roadmap.sh "Broadcast Server")

Build a CLI app that either starts a server or connects to it as a client. When a client sends a message, the server broadcasts it to all connected clients. The point is to understand WebSockets and real-time communication (chat apps, live scoreboards).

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

## Stack (suggested defaults; the first reply states them and I can override)

- **TypeScript + Node 24, ESM** (relative imports need `.js` suffixes), `tsx` for running in development.
- **`ws`** for the WebSocket server and client (the Node WebSocket server is not built in). **`commander`** for the CLI. **`zod`** for validating messages and options. **vitest** for tests in the last step.
- No NestJS: plain Node keeps the WebSocket concepts visible.
- Search the current docs for `ws`, `commander` and `@types/ws` before installing (versions, ESM usage, and whether Node's built-in global `WebSocket` client is worth using instead of `ws` on the client side).
- Executable: a `bin` entry named `broadcast-server` in `package.json`, made available locally with `npm link` (verify the current npm behaviour first).

## Suggested layout (adjust as we go)

```
broadcast-server/
  package.json        (type: module, bin: broadcast-server, scripts)
  tsconfig.json
  src/
    cli.ts            (entry: commander, `start` and `connect` commands)
    config.ts         (defaults + option validation: host, port, name, url)
    protocol.ts       (message types, zod schemas, encode/decode helpers)
    server.ts         (BroadcastServer class: clients set, broadcast, heartbeat, shutdown)
    client.ts         (ChatClient class: connect, send, reconnect, readline)
    logger.ts         (small leveled logger)
  test/               (vitest, real sockets on a random port)
```

## Roadmap

| Step | Focus                                                                                                                                                          | Status            |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| 1    | Project setup: TS ESM, git, CLI skeleton with `start`/`connect` stubs, `npm link`                                                                              | TODO (start here) |
| 2    | Server core: WebSocket server, client set, broadcast to all, remove on close, per-socket error handling                                                        | TODO              |
| 3    | Client: `connect` command, readline input, print incoming, clean exit codes                                                                                    | TODO              |
| 4    | Protocol and robustness: JSON envelope, zod validation, names, join/leave notices, max payload, heartbeat (ping/pong) to drop dead clients, backpressure check | TODO              |
| 5    | Shutdown and resilience: SIGINT/SIGTERM, close frames, drain, client reconnect with exponential backoff + jitter                                               | TODO              |
| 6    | CLI options and config: `--port`, `--host`, `--name`, `--url`, env defaults, helpful errors                                                                    | TODO              |
| 7    | Extensions (pick): message history for new joiners, token authentication, rooms, rate limiting per client                                                      | TODO              |
| 8    | Quality: vitest integration tests with real sockets, README for the project, lint                                                                              | TODO              |

## Design decisions to start with (change only with a reason)

- Broadcast goes to **all connected clients, including the sender**, with a `from` field, so every client sees the same server-ordered timeline; the client may style its own messages differently.
- Messages are **JSON text frames** with a typed envelope (for example `{ type: "message" | "join" | "leave" | "error", from, text, ts }`), validated with zod on receive on both sides. Never trust client input; cap size with `maxPayload`; ignore or reject malformed frames without crashing.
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

## Gotchas carried over from my last project

- Saved files sometimes arrive truncated or altered: if TypeScript says a member is missing, ask me for the whole file.
- Prisma-style silent failures taught me to read the server terminal for the real error: always tell me where errors will appear (which terminal).
- Re-running a command twice can double an effect (in a chat app: send the same message twice); say so when a test is not idempotent.

## Next action for the new session

1. Greet me briefly and say I'm at **Step 1, part 1 (project setup)**. State the stack defaults above in two lines and proceed unless I object; search the current docs for `ws`, `commander`, `@types/ws` and the `bin`/`npm link` workflow first.
2. Give one substantial first step: create the folder and repo, `npm init`, TypeScript ESM config, install dependencies, `.gitignore`, scripts (`dev`, `build`, `start`), `src/cli.ts` with `start` and `connect` commands that only print what they would do, `bin` entry, and the commands to run `broadcast-server start --help` (via `npm link` or `npx tsx`), with expected output.
3. End with the Key concepts block (rule 13) and the commit commands (rule 8), then wait for me.
