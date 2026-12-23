// Starts everything for local development:
//   1. a local Postgres (PGlite) unless DATABASE_URL is set
//   2. database migrations
//   3. the Next.js dev server and the worker
import { spawn } from "node:child_process";
import net from "node:net";
import fs from "node:fs";

const PORT = 54320;
const children = [];
const env = { ...process.env };

function run(name, cmd, args, opts = {}) {
  const child = spawn(cmd, args, { stdio: "inherit", env, ...opts });
  child.on("exit", (code) => {
    if (!shuttingDown && opts.critical !== false) {
      console.error(`[dev] ${name} exited (${code}); stopping`);
      shutdown(code ?? 1);
    }
  });
  children.push(child);
  return child;
}

function waitForPort(port, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const s = net.connect(port, "127.0.0.1");
      s.once("connect", () => { s.end(); resolve(); });
      s.once("error", () => {
        s.destroy();
        if (Date.now() - start > timeoutMs) reject(new Error(`port ${port} never opened`));
        else setTimeout(attempt, 300);
      });
    };
    attempt();
  });
}

function runOnce(cmd, args) {
  return new Promise((resolve, reject) => {
    const c = spawn(cmd, args, { stdio: "inherit", env });
    c.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(" ")} failed`))));
  });
}

let shuttingDown = false;
function shutdown(code = 0) {
  shuttingDown = true;
  for (const c of children.reverse()) c.kill("SIGTERM");
  setTimeout(() => process.exit(code), 1500);
}
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

if (!env.DATABASE_URL) {
  fs.mkdirSync(".data", { recursive: true });
  env.DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${PORT}/postgres`;
  console.log(`[dev] starting local Postgres (PGlite) on ${PORT}, data in .data/pg`);
  run("postgres", process.execPath, [
    "node_modules/@electric-sql/pglite-socket/dist/scripts/server.js",
    "--db=.data/pg",
    `--port=${PORT}`,
    "--max-connections=32",
  ]);
  await waitForPort(PORT);
}

await runOnce("npx", ["tsx", "scripts/migrate.ts"]);
run("worker", "npx", ["tsx", "watch", "--clear-screen=false", "src/worker/index.ts"]);
run("next", "npx", ["next", "dev"]);
