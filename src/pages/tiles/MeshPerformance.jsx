import React from "react";
import PropTypes from "prop-types";

const decimal = (n) => (Number.isFinite(n) ? n.toFixed(1) : "—");
const gib = (n) => decimal(n / 2 ** 30) + " GiB";

export default function MeshPerformance({ data, workers, job, label }) {
  if (!data) return null;
  const { resources: r } = data;
  return (
    <article
      aria-label={label("performanceLink")}
      style={{ overflowX: "auto" }}
    >
      <strong>{label("rollingRate")}</strong>
      <div className="line">
        <span>
          1 min <b>{decimal(data.rate_1m)}</b>
        </span>
        <span>
          15 min <b>{decimal(data.rate_15m)}</b>
        </span>
        <span>
          {label("writeRate")} <b>{gib(data.bytes_per_hour)}/h</b>
        </span>
        <span>
          {label("reserveTime")} <b>{decimal(data.hours_to_reserve)} h</b>
        </span>
      </div>
      {workers && (
        <div className="line">
          <span>
            {label("activeSlots")} {workers.active}
            {workers.capacity == null ? null : ` / ${workers.capacity}`}
          </span>
          <span>
            {label("queuedClients")} {workers.waiting}
          </span>
          <span>
            {label("queuedCount")} {job?.queued || 0}
          </span>
          <span>
            {label("leased")} {job?.leased || 0}
          </span>
        </div>
      )}
      {r && (
        <div className="line">
          <span>
            {label("freeReserve")}{" "}
            <b>
              {gib(r.free)} / {gib(r.reserve)}
            </b>
          </span>
          <span>
            CPU {decimal(r.cpu_percent)}% · RSS {gib(r.rss)}
          </span>
          <span>
            {label("timerLag")} {decimal(r.timer_lag_ms)} ms
          </span>
          <span>
            {label("cacheHits")}{" "}
            {r.cache.requests
              ? decimal(
                  (100 * (r.cache.memory_hits + r.cache.disk_hits)) /
                    r.cache.requests,
                ) + "%"
              : "—"}
          </span>
          {r.backlog != null && (
            <span>
              {label("replicaQueue")} {r.backlog > 10000 ? "10000+" : r.backlog}
            </span>
          )}
        </div>
      )}
      {r && r.free <= r.reserve && (
        <strong role="alert">{label("lowDisk")}</strong>
      )}
      {data.coverage.map((c) => (
        <div key={c.level} className="line">
          <b>L{c.level}</b> {c.ready} / {c.total} (
          {decimal((c.ready * 100) / c.total)}%) · {label("remaining")}{" "}
          {decimal(c.minutes)} min
        </div>
      ))}
      <p className="hint">{label("timingScope")}</p>
      {data.streams.map((s) => (
        <section key={s.level + s.worker}>
          <strong>
            {s.level ? "L" + s.level : label("mixedBatch")} ·{" "}
            {label(s.worker + "Lane")}
          </strong>
          {["local", "browser"].includes(s.worker) && (
            <div className="line">
              <span>{decimal(s.rate_15m)}/min</span>
              <span>
                {label("jobSaved")} {s.created}
              </span>
              <span>
                {label("retried")} {s.retries}
              </span>
              <span>
                {label("jobFailed")} {s.failed}
              </span>
              <span>
                {label("rejections")} {s.rejected}
              </span>
            </div>
          )}
          <table
            style={{
              width: "100%",
              textAlign: "right",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>{label("stageTime")}</th>
                <th>n</th>
                <th>p50</th>
                <th>p95</th>
                <th>max</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(s.timings).map(([stage, v]) => (
                <tr key={stage}>
                  <th style={{ textAlign: "left" }}>
                    {stage.replace(/_ms$/, "").replaceAll("_", " ")}
                  </th>
                  <td>{v.n}</td>
                  <td>{decimal(v.median)}</td>
                  <td>{decimal(v.p95)}</td>
                  <td>{decimal(v.max)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </article>
  );
}
MeshPerformance.propTypes = {
  workers: PropTypes.object,
  job: PropTypes.object,
  data: PropTypes.object,
  label: PropTypes.func.isRequired,
};
