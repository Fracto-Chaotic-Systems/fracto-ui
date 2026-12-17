export const LIMITS = {
  latest: 1800,
  events: 200,
  trace: 2000,
  bytes: 1024 * 1024,
};
export const trace_id = (value) => /^[a-f0-9]{32}$/.test(value || "");
export const object_id = (value) =>
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(
    value || "",
  );
export const sample_key = (e) =>
  `${e.nodeId}:${e.type}:${e.stageId || ""}:${e.target || "local"}`;
export function merge_latest(previous, events) {
  const result = new Map(previous.map((e) => [sample_key(e), e]));
  for (const e of events) {
    if (!["health", "activity_summary"].includes(e.type)) continue;
    const health = result.get(`${e.nodeId}:health::local`);
    if (
      e.type === "activity_summary" &&
      health?.instanceId &&
      e.instanceId &&
      health.instanceId !== e.instanceId
    )
      continue;
    const key = sample_key(e),
      old = result.get(key);
    if (
      e.type === "health" &&
      old &&
      old.instanceId !== e.instanceId &&
      e.timestamp >= old.timestamp
    ) {
      for (const [id, value] of result)
        if (value.nodeId === e.nodeId && value.instanceId !== e.instanceId)
          result.delete(id);
    }
    if (
      (!old || e.timestamp >= old.timestamp) &&
      (old || result.size < LIMITS.latest)
    )
      result.set(key, e);
  }
  return [...result.values()];
}
export function merge_events(previous, incoming, limit = LIMITS.trace) {
  const result = new Map(previous.map((e) => [e.id, e]));
  for (const e of incoming) if (e.id) result.set(e.id, e);
  return [...result.values()]
    .sort(
      (a, b) =>
        a.timestamp - b.timestamp ||
        (a.spanId === b.spanId
          ? a.spanSequence - b.spanSequence
          : (a.id || "").localeCompare(b.id || "")),
    )
    .slice(-limit);
}
export function freshness(event, now = Date.now()) {
  if (!event) return "unknown";
  const age = Math.max(
    now - event.timestamp,
    now - (event.receivedAt || event.timestamp),
  );
  return age < 6000 ? "fresh" : age < 15000 ? "stale" : "unavailable";
}
export function metrics_for(selection, latest, now = Date.now()) {
  const samples = latest.filter(
    (e) =>
      e.type === "activity_summary" &&
      (!selection.nodeId || e.nodeId === selection.nodeId) &&
      (!selection.stages?.length || selection.stages.includes(e.stageId)) &&
      (!selection.target || e.target === selection.target),
  );
  const fresh = samples.filter((e) => freshness(e, now) === "fresh");
  const sum = (field) =>
    fresh.some((e) => Number.isFinite(e[field]))
      ? fresh.reduce((n, e) => n + (e[field] || 0), 0)
      : null;
  return {
    count: sum("count"),
    queued: sum("queued"),
    failed: sum("failed"),
    inFlight: sum("inFlight"),
    bytes: sum("bytes"),
    state: fresh.length ? "fresh" : samples.length ? "stale" : "unknown",
    active: fresh.some((e) => e.inFlight > 0 || e.count > 0),
    oldestAgeMs: fresh.length
      ? Math.max(...fresh.map((e) => e.oldestAgeMs || 0))
      : null,
  };
}
// Presentation inventory v1: logical resources, not inferred physical disk mounts.
export function entity_graph(topology, externalLimit = 3) {
  const local = topology.deploymentId,
    tiles = `${local}/fracto-tiles-server`,
    admin = `${local}/fracto-admin-server`;
  const nodes = [
    {
      id: "installation",
      type: "group",
      position: { x: 0, y: 0 },
      style: {
        width: 1290,
        height: 900,
        background: "#f2f6fa",
        border: "1px solid #9daebe",
        borderRadius: 4,
      },
      data: { label: "Local installation · logical resource map" },
      selectable: false,
    },
  ];
  const entity = (id, label, kind, nodeId, stages, x, y) =>
    nodes.push({
      id,
      type: "entity",
      parentId: "installation",
      position: { x, y },
      data: { label, kind, nodeId, stages },
      style: { width: 218 },
      draggable: false,
    });
  topology.nodes
    .filter((n) => ![tiles, admin].includes(n.id))
    .forEach((n, i) =>
      entity(
        n.id,
        n.serviceId.replace("fracto-", ""),
        "service",
        n.id,
        ["http.server", "http.client"],
        25 + i * 250,
        60,
      ),
    );
  entity(
    tiles,
    "Tiles API",
    "service",
    tiles,
    ["http.server", "tile.lookup", "tile.fetch"],
    25,
    300,
  );
  entity(
    admin,
    "Sharing coordinator",
    "service",
    admin,
    ["mesh.share", "mesh.share.preview"],
    1025,
    250,
  );
  entity(
    "memory",
    "Tile memory cache",
    "data structure",
    tiles,
    ["tile.memory", "tile.evict"],
    340,
    220,
  );
  entity(
    "disk",
    "Tile cache files",
    "logical volume",
    tiles,
    ["tile.disk", "tile.cache"],
    340,
    420,
  );
  entity(
    "source",
    "Authoritative tile source",
    "logical volume",
    tiles,
    ["tile.source"],
    25,
    520,
  );
  entity(
    "queue",
    "Mesh queue / claims",
    "data structure",
    tiles,
    ["mesh.queue", "mesh.claim", "mesh.production"],
    25,
    730,
  );
  entity(
    "index",
    "Tile index / lookup",
    "data structure",
    tiles,
    ["tile.lookup", "tile.lookup.waiter"],
    650,
    220,
  );
  entity(
    "worker",
    "Mesh generation",
    "worker",
    tiles,
    ["mesh.build", "mesh.worker", "mesh.validate"],
    650,
    730,
  );
  entity(
    "mesh-files",
    "Published mesh files",
    "logical volume",
    tiles,
    ["mesh.publish", "mesh.receive"],
    1025,
    520,
  );
  entity(
    "inventory",
    "Mesh inventory",
    "data structure",
    tiles,
    ["mesh.commit", "mesh.receive.accepted"],
    1025,
    730,
  );
  const edges = [];
  const flow = (id, source, target, label, nodeId, stages, extra = {}) =>
    edges.push({
      id,
      source,
      target,
      type: "smoothstep",
      label,
      data: { label, nodeId, stages, ...extra },
      sourceHandle: extra.response || extra.reverse ? "return-out" : "out",
      targetHandle: extra.response || extra.reverse ? "return-in" : "in",
      markerEnd: { type: "arrowclosed" },
      style: { strokeDasharray: "7 5" },
      selectable: true,
    });
  flow("memory", tiles, "memory", "cache read", tiles, ["tile.memory"]);
  flow("disk", tiles, "disk", "cache read / publish", tiles, [
    "tile.disk",
    "tile.cache",
  ]);
  flow("source", "source", tiles, "local tile payload", tiles, ["tile.source"]);
  flow("index", tiles, "index", "index lookup", tiles, ["tile.lookup"]);
  flow("queue", tiles, "queue", "enqueue / claim", tiles, [
    "mesh.queue",
    "mesh.claim",
  ]);
  flow("work", "queue", "worker", "worker dispatch", tiles, ["mesh.worker"]);
  flow("build", tiles, "worker", "tile → mesh processing", tiles, [
    "mesh.build",
  ]);
  flow("publish", "worker", "mesh-files", "validate / publish", tiles, [
    "mesh.publish",
  ]);
  flow("commit", "mesh-files", "inventory", "inventory commit", tiles, [
    "mesh.commit",
  ]);
  flow("share-read", "mesh-files", admin, "local mesh API / payload", admin, [
    "mesh.share",
  ]);
  topology.edges
    .filter(
      (e) =>
        e.kind === "application" &&
        topology.nodes.some((n) => n.id === e.source) &&
        topology.nodes.some((n) => n.id === e.target),
    )
    .forEach((e) =>
      flow(
        `api-${e.id}`,
        e.source,
        e.target,
        "API request",
        e.source,
        ["http.client"],
        { target: e.target },
      ),
    );
  const external = topology.externalEndpoints.slice(0, externalLimit);
  nodes.push({
    id: "incoming-peer",
    type: "entity",
    position: { x: 1450, y: Math.max(650, external.length * 155 + 40) },
    style: { width: 218 },
    data: {
      label: "Incoming mesh peer",
      kind: "external · source unknown",
      nodeId: tiles,
      stages: ["mesh.receive"],
    },
  });
  flow(
    "receive-payload",
    "incoming-peer",
    "mesh-files",
    "incoming mesh · validate / store",
    tiles,
    ["mesh.receive"],
    { reverse: true },
  );
  external.forEach((e, i) => {
    nodes.push({
      id: e.id,
      type: "entity",
      position: { x: 1450, y: 40 + i * 155 },
      style: { width: 218 },
      data: {
        label: e.name,
        kind: "external · opaque",
        target: e.id,
        stages: [],
      },
    });
    if (!["tile_source", "mesh_peer"].includes(e.kind)) return;
    const ec2 = e.kind === "tile_source",
      owner = ec2 ? tiles : admin;
    flow(
      `${e.id}-request`,
      owner,
      e.id,
      ec2 ? "tile fetch API" : "share API / mesh payload",
      owner,
      ec2 ? ["http.client", "tile.fetch"] : ["http.client", "mesh.share"],
      { target: e.id },
    );
    flow(
      `${e.id}-response`,
      e.id,
      owner,
      ec2 ? "tile response payload" : "HTTP response payload",
      owner,
      ["http.client"],
      { target: e.id, response: true },
    );
  });
  return {
    nodes,
    edges,
    overflow: Math.max(0, topology.externalEndpoints.length - externalLimit),
  };
}
