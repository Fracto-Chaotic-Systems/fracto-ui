// OpenAI Codex (GPT-6). Local-only browser benchmark for the W4-F1b sample.
import { build } from "esbuild";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { once } from "node:events";
import path from "node:path";
import process from "node:process";

const pairs = Number(process.argv[2] ?? 3);
const source = process.argv[3] ?? "local";
if (!["local", "98", "182"].includes(source))
  throw Error("Use local, 98 or 182");
if (!Number.isInteger(pairs) || pairs < 1 || pairs > 10)
  throw Error("Choose 1 to 10 cold/warm pairs");
const chrome =
  process.env.CHROME_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find(existsSync);
if (!chrome) throw Error("Set CHROME_PATH to a Chromium browser executable");
async function bundle(entry) {
  const result = await build({
    entryPoints: [path.resolve(import.meta.dirname, "..", entry)],
    bundle: true,
    format: "esm",
    write: false,
    define: { "process.env": "{}" },
  });
  return result.outputFiles[0].contents;
}
const assets = new Map([
  ["/run.js", await bundle("test/mesh_loading_browser.js")],
  [
    "/MeshFlight.worker.js",
    await bundle("src/pages/games/meshflight/MeshFlight.worker.js"),
  ],
]);

async function pair() {
  const profile = await mkdtemp(path.join(tmpdir(), "fracto-mesh-loading-"));
  const token = "/" + randomUUID();
  const rows = [];
  const { promise, resolve, reject } = Promise.withResolvers();
  let origin, browser, timer;
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if ("http://" + req.headers.host !== origin) {
      res.writeHead(403).end();
      return;
    }
    if (req.method === "GET" && assets.has(req.url)) {
      res.setHeader("Content-Type", "application/javascript");
      return res.end(assets.get(req.url));
    }
    if (req.method === "GET" && ["/cold", "/warm"].includes(req.url)) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(`<!doctype html><title>W4-F1b loading benchmark</title>
      <canvas></canvas><script type="module">
      const mode=location.pathname.slice(1);
      let result;
      try {
        const {measure}=await import("/run.js");
        result=await measure(document.querySelector("canvas"),mode,"${source}");
        result.browser=navigator.userAgent;
      }catch(e){result={error:String(e),stack:e.stack}}
      await fetch("${token}",{method:"POST",body:JSON.stringify(result)});
      if(mode==="cold"&&!result.error)location.replace("/warm");
      </script>`);
    }
    if (
      req.method !== "POST" ||
      req.url !== token ||
      req.headers.origin !== origin
    )
      return res.writeHead(404).end();
    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 16384) throw Error("Invalid result size");
      }
      const row = JSON.parse(body);
      if (row.error) throw Error(row.error + " " + row.stack);
      if (row.mode !== (rows.length ? "warm" : "cold"))
        throw Error("Unexpected cache order");
      rows.push(row);
      res.end("ok");
      if (rows.length === 2) resolve(rows);
    } catch (e) {
      res.writeHead(400).end();
      reject(e);
    }
  });
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    origin = "http://127.0.0.1:" + server.address().port;
    browser = spawn(
      chrome,
      [
        "--headless=new",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-networking",
        "--remote-debugging-pipe",
        "--user-data-dir=" + profile,
        "--window-size=1024,650",
        origin + "/cold",
      ],
      {
        windowsHide: true,
        stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
      },
    );
    browser.once("error", reject);
    browser.once("exit", (code) =>
      reject(Error("Browser exited early: " + code)),
    );
    browser.stdio[4].resume();
    browser.stdio[3].on("error", reject);
    timer = setTimeout(
      () => reject(Error("Browser benchmark timed out")),
      source === "local" ? 150000 : 1250000,
    );
    return await promise;
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
    if (browser?.pid && browser.exitCode === null) {
      const stopped = once(browser, "exit");
      const fallback = setTimeout(() => browser.kill(), 5000);
      browser.stdio[3].end(
        JSON.stringify({ id: 1, method: "Browser.close" }) + "\0",
      );
      await stopped;
      clearTimeout(fallback);
    }
    await rm(profile, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 300,
    });
  }
}
const runs = [];
for (let i = 0; i < pairs; i++) {
  const rows = await pair();
  runs.push(...rows);
  console.error(
    "Pair",
    i + 1,
    rows.map((r) => [r.mode, r.timesMs]),
  );
}
function median(values) {
  const sorted = values.sort((a, b) => a - b);
  return (
    (sorted[Math.floor((pairs - 1) / 2)] + sorted[Math.floor(pairs / 2)]) / 2
  );
}
const medianMs = {};
for (const mode of ["cold", "warm"]) {
  const rows = runs.filter((r) => r.mode === mode);
  medianMs[mode] = Object.fromEntries(
    Object.keys(rows[0].timesMs).map((key) => [
      key,
      median(rows.map((r) => r.timesMs[key])),
    ]),
  );
}
console.log(
  JSON.stringify(
    {
      source,
      destination: source === "local" ? "W4-F1b" : "W7-N1a",
      meshes: source === "local" ? 75 : 114,
      medianMs,
      runs,
    },
    null,
    2,
  ),
);
