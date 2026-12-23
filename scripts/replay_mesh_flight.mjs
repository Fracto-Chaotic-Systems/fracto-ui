// Local-only alternating benchmark. Both inputs are immutable replay directories.
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { build } from "esbuild";
import path from "node:path";
import {
  TERRAIN_MESH_PROFILE_V2 as v2,
  TERRAIN_MESH_PROFILE_V3 as v3,
} from "@fracto/sdk/terrain/Profile.js";
import { MeshInventory } from "@fracto/sdk/terrain/Inventory.js";
import { plan_runtime_terrain } from "@fracto/sdk/terrain/RuntimePlan.js";
import { gunzipSync } from "node:zlib";
const [baseline, candidate, out, chrome] = process.argv.slice(2);
const pair = process.argv[6] === "--pair";
const modes = pair
  ? ["v2", "blended", "owner", "replica"]
  : ["v2", "blended", "v3"];
mkdirSync(out);
const ui = path.resolve(import.meta.dirname, "..");
const assets = new Map();
import { createHash } from "node:crypto";
import { decode_terrain_gzip_v3 } from "@fracto/sdk/terrain/MeshV3.js";
const digest = (b) => createHash("sha256").update(b).digest("hex");
const preview = new Map();
if (pair) {
  const index = JSON.parse(
    readFileSync(path.join(ui, "flight-blended-index.local")),
  );
  const archive = readFileSync(path.join(ui, "flight-blended.local"));
  if (digest(archive) !== index.sha256) throw Error("Changed preview");
  const bytes = gunzipSync(archive);
  const base = JSON.parse(readFileSync(path.join(baseline, "records.json")));
  if (
    index.records.length !== base.length ||
    bytes.length !== base.length * 65536
  )
    throw Error("Incomplete preview");
  for (const [i, r] of index.records.entries()) {
    if (
      !base.some(
        (b) =>
          b.short_code === r.short_code &&
          b.sha256 === r.sha256 &&
          b.namespace === r.namespace,
      )
    )
      throw Error("Preview contributors differ at " + r.short_code);
    preview.set(r.short_code, bytes.subarray(i * 65536, (i + 1) * 65536));
  }
}
for (const [version, dir, profile] of [
  [2, baseline, v2],
  ...(pair
    ? [
        ["owner", path.join(candidate, "owner", "served"), v3],
        ["replica", path.join(candidate, "replica", "served"), v3],
      ]
    : [[3, candidate, v3]]),
]) {
  const records = JSON.parse(readFileSync(path.join(dir, "records.json")));
  if (
    pair &&
    (records.length !== preview.size ||
      new Set(records.map((r) => r.short_code)).size !== preview.size)
  )
    throw Error("Incomplete replay");
  let inv;
  for (const row of records) {
    if (!/^[a-f0-9]{64}$/.test(row.sha256)) throw Error("Bad record");
    const bytes = readFileSync(path.join(dir, row.sha256)),
      raw = gunzipSync(bytes);
    const h = JSON.parse(raw.subarray(16, 16 + raw.readUInt32LE(8)));
    if (digest(bytes) !== row.sha256) throw Error("Changed replay file");
    if (pair && profile === v3) {
      const { tones } = await decode_terrain_gzip_v3(bytes);
      if (!preview.get(row.short_code)?.equals(tones))
        throw Error("Preview mismatch " + version + " " + row.short_code);
    }
    inv ??= new MeshInventory({
      source_generation: h.source_generation,
      terrain_profile: profile,
    });
    if (
      inv.namespace !== row.namespace ||
      h.namespace !== row.namespace ||
      h.short_code !== row.short_code
    )
      throw Error("Replay identity mismatch");
    inv.upsert({
      ...row,
      status: "ready",
      compressed_bytes: bytes.length,
      neighbor_mask: h.neighbor_mask,
      window_sha256: h.window_sha256,
      dependency_current: true,
    });
    assets.set("/" + version + "/" + row.short_code, bytes);
  }
  assets.set("/" + version + "/inventory", JSON.stringify(inv.summary()));
  for (const [x, scope, res] of [
    [0, 4, 2048],
    [0, 4, 4096],
    [-1, 2, 4096],
    [1, 2, 4096],
  ]) {
    const plan = plan_runtime_terrain(
      inv,
      {
        focal_point_x: x,
        focal_point_y: x ? 1 : 0,
        scope,
        aspect_ratio: 1,
        minimum_resolution: res,
      },
      () => 0,
    );
    assets.set("/" + version + "/" + x + "-" + res, JSON.stringify(plan));
  }
}
for (const s of ["", "-index"]) {
  const name = "flight-blended" + s + ".local";
  assets.set("/" + name, readFileSync(path.join(ui, name)));
}
for (const [url, file] of [
  ["/main.js", "test/mesh_flight_benchmark.js"],
  ["/tones.js", "src/pages/games/meshflight/MeshFlightTones.js"],
  ["/MeshFlight.worker.js", "src/pages/games/meshflight/MeshFlight.worker.js"],
]) {
  assets.set(
    url,
    (
      await build({
        entryPoints: [path.join(ui, file)],
        bundle: true,
        write: false,
        format: "esm",
        define: { "process.env": "{}" },
      })
    ).outputFiles[0].contents,
  );
}
assets.set(
  "/",
  `<body style="margin:0"><canvas></canvas><script type=module>
import {benchmark} from "./main.js";
import {preview_tones} from "./tones.js";
const canvas=document.querySelector("canvas");
const pending=[];
const send=async(url,data)=>{const r=await fetch("/"+url,{method:"POST",body:data});if(!r.ok)throw Error(url+" "+r.status);await r.text()};
try{
const modes=${JSON.stringify(modes)};
for(let i=0;i<${pair ? 8 : process.argv.includes("--inspect") ? 3 : 18};i++){
const mode=modes[(i+Math.floor(i/(2*modes.length)))%modes.length],size=Math.floor(i/modes.length)%2+1;
const get=async(p,o)=>{const r=await fetch("/"+(mode==="v3"?3:mode==="owner"||mode==="replica"?mode:2)+"/"+p,o);if(!r.ok)throw Error(p);return r};
const api={mesh_inventory:async o=>(await get("inventory",o)).json(),mesh_terrain:async(q,o)=>(await get(q.focal_point_x+"-"+q.minimum_resolution,o)).json(),mesh_file:async(c,o)=>(await get(c,o)).arrayBuffer()};
if(mode==="blended")api.preview_tones=(catalog,signal)=>preview_tones(api,catalog,"blended",signal);
const result=await benchmark(canvas,api,(c,label="fixed")=>{if(i<2*modes.length)pending.push(send("shot/"+i+"-"+label,c.toDataURL()))},{width:960*size,height:540*size});
const gl=canvas.getContext("webgl2"),ext=gl.getExtension("WEBGL_debug_renderer_info");
await send("result",JSON.stringify({i,mode,renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),...result}));
}
await Promise.all(pending);await send("end","done");
}catch(e){await send("end",String(e)+" "+e.stack)}
</script>`,
);
let child, timer;
const server = createServer(async (req, res) => {
  if (req.headers.host !== "127.0.0.1:" + server.address().port) {
    res.writeHead(403);
    res.end();
    return;
  }
  if (req.method === "GET" && assets.has(req.url)) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Type",
      req.url === "/"
        ? "text/html"
        : req.url.endsWith(".js")
          ? "application/javascript"
          : "application/octet-stream",
    );
    res.end(assets.get(req.url));
    return;
  }
  if (req.method !== "POST") {
    res.writeHead(404);
    res.end();
    return;
  }
  let body = "";
  try {
    for await (const c of req) {
      body += c;
      if (body.length > 16000000) {
        res.destroy();
        return;
      }
    }
  } catch (e) {
    console.error("Upload failed", e.message);
    process.exitCode = 1;
    return;
  }
  res.end();
  if (/^\/shot\/[0-9]+-[a-z]+$/.test(req.url))
    writeFileSync(
      path.join(out, req.url.slice(6) + ".png"),
      Buffer.from(body.split(",")[1], "base64"),
    );
  else console.log(body);
  if (req.url === "/end") {
    if (body !== "done") process.exitCode = 1;
    stop();
  }
});
function stop() {
  clearTimeout(timer);
  child.kill();
  server.closeAllConnections();
  server.close();
}
server.listen(0, "127.0.0.1", () => {
  child = spawn(
    chrome,
    [
      "--headless=new",
      "--enable-gpu",
      "--disable-background-networking",
      "--no-first-run",
      "--no-default-browser-check",
      "--user-data-dir=" + mkdtempSync(path.resolve(out, "chrome-")),
      "http://127.0.0.1:" + server.address().port,
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  timer = setTimeout(() => {
    console.error("timeout");
    process.exitCode = 1;
    stop();
  }, 660000);
});
