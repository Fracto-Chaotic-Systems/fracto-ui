import React, { Component } from "react";
import styled from "styled-components";
import AdminBackend from "../../backend/AdminBackend.jsx";
import { LOG_RETENTION_TEXT as t } from "../../text/AdminText.jsx";
import { meshAccessError } from "./meshAccessError.js";

const Panel = styled.section`
  margin: 1rem 0;
  padding: 1rem;
  border: 1px solid #c5d1d6;
  border-radius: 0.4rem;
  background: white;
  color: #263e49;
  header {
    display: flex;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
    justify-content: space-between;
  }
  button {
    font: inherit;
    cursor: pointer;
    border: 1px solid #164777;
    color: #164777;
    background: white;
    padding: 0.4rem 0.85rem;
    border-radius: 0.3rem;
  }
  button:hover {
    background: #edf4fb;
  }
  button:disabled {
    cursor: wait;
    opacity: 0.6;
  }
  button.remove {
    background: #a42b24;
    color: white;
    border-color: #a42b24;
  }
  button.remove:hover {
    background: #81231d;
  }
  .files {
    max-height: 15rem;
    overflow: auto;
    margin: 0.75rem 0;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9rem;
  }
  th,
  td {
    padding: 0.4rem;
    text-align: left;
    border-bottom: 1px solid #dde5ea;
    overflow-wrap: anywhere;
  }
  th {
    position: sticky;
    top: 0;
    background: #edf4fb;
  }
  tr > :last-child {
    text-align: right;
    white-space: nowrap;
  }
  [role="alert"] {
    color: #972b21;
  }
`;
const size = (bytes) => {
  const unit = bytes >= 1024 ** 2 ? 2 : bytes >= 1024 ? 1 : 0;
  const value = (bytes / 1024 ** unit).toLocaleString(undefined, {
    maximumFractionDigits: 1,
  });
  return value + " " + t.sizeUnits[unit];
};

export default class AdminLogRetention extends Component {
  state = { busy: null, report: null, message: "", error: "" };
  async run(action) {
    const { busy, report } = this.state;
    if (busy || (action === "remove" && !report?.id)) return;
    this.setState({ busy: action, report: null, message: "", error: "" });
    try {
      const result = await AdminBackend.log_retention(
        action,
        this.props.url,
        report?.id,
      );
      if (action === "scan") {
        if (!Array.isArray(result.files)) throw Error();
        this.setState({ report: result });
      } else {
        if (!Number.isInteger(result.removed)) throw Error();
        this.setState({ message: t.done(result, size(result.bytes)) });
      }
    } catch (error) {
      this.setState({
        error:
          error.status === 409
            ? t.expired
            : meshAccessError(error) ||
              (action === "remove" ? t.uncertain : t.unavailable),
      });
    } finally {
      this.setState({ busy: null });
    }
  }
  render() {
    const { busy, report, message, error } = this.state;
    return (
      <Panel>
        <header>
          <strong>{t.title}</strong>
          <button
            type="button"
            disabled={!!busy}
            onClick={() => this.run("scan")}
          >
            {busy === "scan" ? t.scanning : t.scan}
          </button>
        </header>
        <div role="status">
          {busy === "remove" ? t.removing : message}
          {report && <p>{t.summary(report)}</p>}
        </div>
        {error && <p role="alert">{error}</p>}
        {report?.unreadable > 0 && (
          <p role="alert">{t.unreadable(report.unreadable)}</p>
        )}
        {report?.files.length > 0 && (
          <>
            <div className="files">
              <table>
                <thead>
                  <tr>
                    <th>{t.file}</th>
                    <th>{t.modified}</th>
                    <th>{t.size}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.files.map((file) => (
                    <tr key={file.name}>
                      <td>{file.name}</td>
                      <td>{new Date(file.modified).toLocaleString()}</td>
                      <td>{size(file.bytes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              {t.confirm(
                report.files.length,
                size(report.files.reduce((n, f) => n + f.bytes, 0)),
                this.props.name,
              )}
            </p>
            <button
              className="remove"
              type="button"
              onClick={() => this.run("remove")}
            >
              {t.remove}
            </button>
          </>
        )}
      </Panel>
    );
  }
}
