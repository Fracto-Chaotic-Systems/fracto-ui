import { memo, useCallback, useMemo, useState } from "react";
import { ReactFlow, Controls, Handle, Position } from "@xyflow/react";
import "@xyflow/react/style.css";
import { entity_graph, metrics_for, freshness } from "./TelemetryModel.js";

const Entity = memo(function Entity({ data, selected }) {
  const m = data.metrics;
  return (
    <div
      className={`telemetry-entity ${selected ? "selected" : ""} ${m?.failed > 0 ? "failed" : ""}`}
    >
      <Handle
        type="target"
        id="in"
        position={Position.Left}
        isConnectable={false}
      />
      <small>{data.kind}</small>
      <strong>{data.label}</strong>
      <span>
        {data.kind?.startsWith("external")
          ? "local observations "
          : "activity "}
        {m?.state || "unknown"}
        {data.health ? ` · emitter ${data.health}` : ""}
      </span>
      <span>
        {m?.inFlight ?? "—"} active stages · {m?.count ?? "—"} completions
      </span>
      {m?.failed > 0 && <span>⚠ {m.failed} failed stages</span>}
      {m?.queued !== null && m?.queued !== undefined && (
        <span>{m.queued} queued</span>
      )}
      {m?.oldestAgeMs > 0 && (
        <span>
          Reported oldest active {(m.oldestAgeMs / 1000).toFixed(1)} s
        </span>
      )}
      <Handle
        type="source"
        id="out"
        position={Position.Right}
        isConnectable={false}
      />
      <Handle
        type="source"
        id="return-out"
        position={Position.Left}
        style={{ top: "75%" }}
        isConnectable={false}
      />
      <Handle
        type="target"
        id="return-in"
        position={Position.Right}
        style={{ top: "75%" }}
        isConnectable={false}
      />
    </div>
  );
});
const nodeTypes = { entity: Entity };
const defaults = {
  labelStyle: { fontSize: 11, fill: "#344b61" },
  labelBgStyle: { fill: "#fff", fillOpacity: 0.94 },
  interactionWidth: 22,
};

export default function TelemetryTopology({
  topology,
  latest,
  now,
  onSelect,
  animate = true,
}) {
  const [apis, setApis] = useState(false),
    [table, setTable] = useState(false);
  const [expanded, setExpanded] = useState(false),
    [allExternal, setAllExternal] = useState(false);
  const graph = useMemo(
    () => entity_graph(topology, allExternal ? 12 : 3),
    [topology, allExternal],
  );
  const nodes = useMemo(
    () =>
      graph.nodes.map((n) =>
        n.type !== "entity"
          ? n
          : {
              ...n,
              data: {
                ...n.data,
                metrics: metrics_for(n.data, latest, now),
                health:
                  n.data.kind === "service"
                    ? freshness(
                        latest.find(
                          (e) =>
                            e.type === "health" && e.nodeId === n.data.nodeId,
                        ),
                        now,
                      )
                    : null,
              },
            },
      ),
    [graph, latest, now],
  );
  const edges = useMemo(
    () =>
      graph.edges
        .filter((e) => apis || !e.id.startsWith("api-"))
        .map((e) => {
          const m = metrics_for(e.data, latest, now);
          // Summary completion proves a local exchange, not receipt/processing at a peer.
          const observed = e.data.response
            ? m.count > 0 && m.bytes > 0
            : m.active;
          return {
            ...e,
            animated: animate && observed,
            data: { ...e.data, metrics: m },
            style: {
              strokeDasharray: "7 5",
              stroke:
                m.failed > 0 ? "#b43434" : observed ? "#14756e" : "#8c9dad",
              strokeWidth: observed ? 2 : 1,
              opacity: observed ? 1 : 0.5,
            },
          };
        }),
    [graph, apis, latest, now, animate],
  );
  const selectNode = useCallback(
    (_, node) => {
      if (node.type === "entity") {
        onSelect(node.data);
        setExpanded(false);
      }
    },
    [onSelect],
  );
  const selectEdge = useCallback(
    (_, edge) => {
      onSelect(edge.data);
      setExpanded(false);
    },
    [onSelect],
  );
  return (
    <section
      aria-label="Server entity topology"
      className={expanded ? "telemetry-expanded" : ""}
      onKeyDown={(e) => {
        if (e.key === "Escape") setExpanded(false);
      }}
    >
      <div className="telemetry-toolbar">
        <button onClick={() => setExpanded((value) => !value)}>
          {expanded ? "Close expanded topology" : "Expand topology"}
        </button>
        <label>
          <input
            type="checkbox"
            checked={allExternal}
            onChange={(e) => setAllExternal(e.target.checked)}
          />{" "}
          More external endpoints
        </label>
        <label>
          <input
            type="checkbox"
            checked={apis}
            onChange={(e) => setApis(e.target.checked)}
          />{" "}
          Service API routes
        </label>
        <label>
          <input
            type="checkbox"
            checked={table}
            onChange={(e) => setTable(e.target.checked)}
          />{" "}
          Accessible entity list
        </label>
      </div>
      <label>
        Inspect opaque endpoint{" "}
        <select
          value=""
          onChange={(e) => {
            const endpoint = topology.externalEndpoints.find(
              (item) => item.id === e.target.value,
            );
            if (endpoint)
              onSelect({
                label: endpoint.name,
                target: endpoint.id,
                stages: [],
              });
          }}
        >
          <option value="">Choose endpoint…</option>
          {topology.externalEndpoints.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </label>
      <p className="telemetry-note">
        Dashed lines: labeled API or local payload flows. Faint: possible route.
        Moving: locally observed activity. Volumes are logical; capacity is not
        measured.
      </p>
      <div className="telemetry-graph">
        <ReactFlow
          key={expanded ? "expanded" : "inline"}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          defaultEdgeOptions={defaults}
          onNodeClick={selectNode}
          onEdgeClick={selectEdge}
          nodesDraggable={false}
          nodesConnectable={false}
          edgesReconnectable={false}
          deleteKeyCode={null}
          fitView
          minZoom={0.2}
          maxZoom={1.8}
          onlyRenderVisibleElements
        >
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      {graph.overflow > 0 && (
        <p>
          {graph.overflow} further opaque endpoints omitted from the bounded
          graph.
        </p>
      )}
      {table && (
        <>
          <ul className="telemetry-entity-list">
            {nodes
              .filter((n) => n.type === "entity")
              .map((n) => (
                <li key={n.id}>
                  <button onClick={() => onSelect(n.data)}>
                    {n.data.label} · {n.data.kind} · {n.data.metrics.state}
                  </button>
                </li>
              ))}
          </ul>
          <ul className="telemetry-entity-list">
            {edges.map((e) => (
              <li key={e.id}>
                <button onClick={() => onSelect(e.data)}>
                  {e.label}: {nodes.find((n) => n.id === e.source)?.data.label}{" "}
                  → {nodes.find((n) => n.id === e.target)?.data.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
