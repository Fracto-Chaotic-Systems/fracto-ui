// Serve the same harness against either lab origin without deploying a UI or
// enabling a browser generator. No filesystem serving or general proxy.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { build } from "esbuild";
import path from "node:path";
import process from "node:process";

const host = process.argv[2];
if (!["98", "182"].includes(host)) throw Error("Choose lab host 98 or 182");
const tones = process.argv[3] ?? "stored";
if (!["stored", "flat", "blended"].includes(tones))
  throw Error("Choose stored, flat or blended");
const origin = "http://10.0.0." + host + ":3000";
const ui = path.resolve(import.meta.dirname, "..");
async function bundle(entry) {
  const result = await build({
    entryPoints: [path.join(ui, entry)],
    bundle: true,
    format: "esm",
    write: false,
    define: { "process.env": "{}" },
  });
  return result.outputFiles[0].contents;
}
const assets = new Map([
  ["/benchmark.js", await bundle("test/mesh_flight_benchmark.js")],
  [
    "/MeshFlight.worker.js",
    await bundle("src/pages/games/meshflight/MeshFlight.worker.js"),
  ],
]);
if (tones !== "stored") {
  assets.set(
    "/tones.js",
    await bundle("src/pages/games/meshflight/MeshFlightTones.js"),
  );
  for (const suffix of ["", "-index"]) {
    const name = "flight-" + tones + suffix + ".local";
    assets.set("/" + name, readFileSync(path.join(ui, name)));
  }
}
const html = `<!doctype html><meta charset="utf-8"><title>Mesh flight · ${host}</title>
<style>body{background:#13212c;color:white;font:15px system-ui}canvas{display:block}</style>
<h2>Mesh flight · ${origin}</h2><canvas></canvas><pre>Loading level 3…</pre>
<script type="module">
import {benchmark} from "./benchmark.js";
const output=document.querySelector("pre");
const get=async (path,options)=>{
 const response=await fetch("/tiles/"+path,options);
 if(!response.ok)throw Error(path+" HTTP "+response.status);
 return response;
};
const api={
 mesh_inventory:options=>get("mesh_inventory",options).then(r=>r.json()),
 mesh_terrain:(params,options)=>get("mesh_terrain?"+new URLSearchParams(params),options).then(r=>r.json()),
 mesh_file:(code,options)=>get("meshes/"+code,options).then(r=>r.arrayBuffer()),
};
const tones=${JSON.stringify(tones)};
if(tones!=="stored"){
 const {preview_tones}=await import("/tones.js");
 api.preview_tones=(catalog,signal)=>preview_tones(api,catalog,tones,signal);
}
try{
 const result=await benchmark(document.querySelector("canvas"),api,()=>{output.textContent="Flying the 12-second circuit…"});
 output.textContent=JSON.stringify(result,null,2);
}catch(error){output.textContent=String(error)}
</script>`;
const server = createServer(async (req, res) => {
  const url = req.url;
  if (
    req.method !== "GET" ||
    req.headers.host !== "127.0.0.1:" + server.address().port
  ) {
    res.writeHead(403);
    return res.end();
  }
  res.setHeader("Cache-Control", "no-store");
  if (url === "/") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.end(html);
  }
  if (assets.has(url)) {
    res.setHeader(
      "Content-Type",
      url.endsWith(".js")
        ? "application/javascript"
        : "application/octet-stream",
    );
    return res.end(assets.get(url));
  }
  if (
    !/^\/tiles\/(mesh_inventory|mesh_terrain\?focal_point_x=0&focal_point_y=0&scope=4&aspect_ratio=1&minimum_resolution=(2048|4096)|mesh_terrain\?focal_point_x=-?1&focal_point_y=1&scope=2&aspect_ratio=1&minimum_resolution=4096|meshes\/[01][0-3]{2,4})$/.test(
      url,
    )
  ) {
    res.writeHead(404);
    return res.end();
  }
  try {
    const response = await fetch(origin + "/api" + url, {
      headers: { Origin: origin },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const bytes = await response.arrayBuffer();
    res.writeHead(response.status, {
      "Content-Type": "application/octet-stream",
    });
    res.end(Buffer.from(bytes));
  } catch {
    res.writeHead(502);
    res.end();
  }
});
server.listen(0, "127.0.0.1", () =>
  console.log(
    "Open http://127.0.0.1:" +
      server.address().port +
      "/ in Chrome. Press Ctrl+C to stop.",
  ),
);
