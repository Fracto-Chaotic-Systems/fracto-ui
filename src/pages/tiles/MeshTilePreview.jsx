import React, { Component } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";
import TilesBackend from "../../backend/TilesBackend.jsx";
import AppText from "../../AppText.jsx";
import { MESH_OPERATION_TEXT as TEXT } from "../../text/TilesText.jsx";
import { TILE_RENDER_WIDTH_PX } from "./TilesUtils.jsx";
import {
  decode_preview_mesh,
  paint_preview_tile,
} from "./MeshTilePreviewData.js";
import MeshTilePreviewScene from "./MeshTilePreviewScene.js";
import FractoCanvasBuffer from "@fracto/sdk/FractoCanvasBuffer.js";

const Preview = styled.div`
  .canvases {
    display: flex;
    justify-content: center;
    gap: min(1rem, 3%);
  }
  figure {
    margin: 0;
    flex: 0 1 ${TILE_RENDER_WIDTH_PX}px;
    min-width: 0;
  }
  .preview-surface {
    background: #e8e8e8;
    box-shadow: 5px 5px 10px #0004;
  }
  .canvases[data-waiting="true"] canvas {
    opacity: 0;
    pointer-events: none;
  }
  canvas {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 1;
    background: #17212b;
  }
  figcaption {
    overflow-wrap: anywhere;
    text-align: center;
    margin: 0.5rem 0;
  }
  .preview-status {
    min-height: 1.5em;
    line-height: 1.5;
    margin: 0.5rem 0;
  }
  label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0.5rem 0;
  }
`;

export default class MeshTilePreview extends Component {
  static propTypes = {
    children: PropTypes.node,
    frame: PropTypes.object,
    short_code: PropTypes.string,
    namespace: PropTypes.string,
    profile: PropTypes.object,
    sha256: PropTypes.string,
    boundary_policy: PropTypes.string,
    scope: PropTypes.number.isRequired,
  };
  source = React.createRef();
  terrain = React.createRef();
  state = {
    status: "preview_waiting",
    height: 1,
    displayed: null,
    webgl_failed: false,
  };
  sequence = 0;
  componentDidMount() {
    this.alive = true;
    try {
      this.scene = new MeshTilePreviewScene(
        this.terrain.current,
        TILE_RENDER_WIDTH_PX,
      );
    } catch {
      this.setState({ webgl_failed: true });
    }
    if (this.props.frame) this.showFrame();
    else this.load();
  }
  componentDidUpdate(previous) {
    if (this.props.frame && previous.frame !== this.props.frame)
      this.showFrame();
    else if (
      previous.short_code !== this.props.short_code ||
      previous.sha256 !== this.props.sha256 ||
      previous.profile?.version !== this.props.profile?.version ||
      previous.namespace !== this.props.namespace ||
      previous.boundary_policy !== this.props.boundary_policy
    )
      this.load();
    else if (previous.scope !== this.props.scope) this.install();
  }
  componentWillUnmount() {
    this.alive = false;
    this.sequence++;
    this.request?.abort();
    this.scene?.dispose();
  }
  install = () => {
    if (this.data && this.scene)
      this.scene.install(
        this.data,
        this.texture,
        this.props.scope,
        this.state.height,
      );
  };
  drawSource = () => {
    const context = this.source.current.getContext("2d");
    context.imageSmoothingEnabled = false;
    context.clearRect(0, 0, TILE_RENDER_WIDTH_PX, TILE_RENDER_WIDTH_PX);
    context.drawImage(
      this.texture,
      0,
      0,
      TILE_RENDER_WIDTH_PX,
      TILE_RENDER_WIDTH_PX,
    );
  };
  showFrame = () => {
    const { tile, metadata, geometry } = this.props.frame;
    const code = metadata.short_code;
    // Windowed tiles get their colors from the worker. Keep the last pair
    // visible until the next geometry and its tones arrive together.
    if (metadata.window_sha256) {
      if (!geometry) {
        this.setState({ status: "preview_loading" });
        return;
      }
      try {
        if (
          !geometry.tones ||
          geometry.metadata.short_code !== code ||
          geometry.metadata.window_sha256 !== metadata.window_sha256
        )
          throw Error("Wrong preview window");
        // Finish the new texture offscreen and replace both views in one turn.
        // Scene.install disposes the previous mesh after preparing its successor.
        const texture = document.createElement("canvas");
        texture.width = texture.height = 256;
        paint_preview_tile(geometry, texture);
        this.scene?.install(
          geometry,
          texture,
          this.props.scope,
          this.state.height,
        );
        this.texture = texture;
        this.data = geometry;
        this.lastTile = tile;
        this.drawSource();
        this.setState({ displayed: code, status: null });
      } catch {
        this.setState({ status: "preview_failed" });
      }
      return;
    }
    try {
      if (this.lastTile !== tile) {
        this.data = null;
        this.scene?.clear_mesh();
        this.scene?.draw();
        this.texture = document.createElement("canvas");
        this.texture.width = this.texture.height = 256;
        FractoCanvasBuffer.buffer_to_canvas(
          tile,
          this.texture.getContext("2d"),
        );
        this.drawSource();
        this.lastTile = tile;
      }
      if (geometry) {
        if (geometry.metadata.short_code !== code)
          throw Error("Wrong preview tile");
        this.data = geometry;
        this.install();
      }
      this.setState({ displayed: code, status: null });
    } catch {
      this.setState({ status: "preview_failed" });
    }
  };
  load = async () => {
    const sequence = ++this.sequence;
    this.request?.abort();
    if (this.props.boundary_policy === "neighbor-halo-v1" || this.data?.tones) {
      this.data = null;
      this.scene?.clear_mesh();
      this.scene?.draw();
      this.source.current
        .getContext("2d")
        .clearRect(0, 0, TILE_RENDER_WIDTH_PX, TILE_RENDER_WIDTH_PX);
      this.setState({ displayed: null, status: "preview_waiting" });
    }
    if (!this.props.short_code) return;
    const code = this.props.short_code;
    const request = (this.request = new AbortController());
    const timeout = setTimeout(() => request.abort(), 20000);
    this.setState({ status: "preview_loading" });
    try {
      const compressed = await TilesBackend.mesh_file(code, {
        identity: this.props,
        signal: request.signal,
      });
      const data = await decode_preview_mesh(
        compressed,
        this.props.boundary_policy,
        this.props,
      );
      if (!this.alive || sequence !== this.sequence) return;
      if (data.metadata.short_code !== code) throw new Error("Wrong tile mesh");
      this.data = data;
      this.texture = document.createElement("canvas");
      this.texture.width = this.texture.height = 256;
      paint_preview_tile(data, this.texture);
      this.drawSource();
      this.install();
      this.setState({ status: null, displayed: code });
    } catch {
      if (this.alive && sequence === this.sequence)
        this.setState({ status: "preview_failed" });
    } finally {
      clearTimeout(timeout);
    }
  };
  change_height = (event) =>
    this.setState({ height: Number(event.target.value) }, this.install);
  render() {
    const { status, height, displayed, webgl_failed } = this.state;
    const message = status === "preview_loading" && displayed ? null : status;
    return (
      <Preview>
        <div
          className="canvases"
          data-waiting={!displayed && !this.props.short_code}
        >
          <figure>
            <div className="preview-surface">
              <canvas
                ref={this.source}
                width={TILE_RENDER_WIDTH_PX}
                height={TILE_RENDER_WIDTH_PX}
                aria-label={AppText.get(TEXT.preview_tile)}
              />
            </div>
            <figcaption>
              {AppText.get(TEXT.preview_tile)}
              {displayed && ` · ${displayed}`}
            </figcaption>
          </figure>
          <figure>
            <div className="preview-surface">
              <canvas
                ref={this.terrain}
                width={TILE_RENDER_WIDTH_PX}
                height={TILE_RENDER_WIDTH_PX}
                aria-label={AppText.get(TEXT.preview_mesh)}
              />
            </div>
            <figcaption>{AppText.get(TEXT.preview_mesh)}</figcaption>
          </figure>
        </div>
        <p className="preview-status" role="status">
          {message ? AppText.get(TEXT[message]) : null}
        </p>
        {webgl_failed && <p role="alert">{AppText.get(TEXT.preview_webgl)}</p>}
        {this.props.children}
        <label>
          {AppText.get(TEXT.preview_height)}
          <input
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={height}
            onChange={this.change_height}
            disabled={webgl_failed}
          />
          <output>{Math.round(height * 100)}%</output>
        </label>
      </Preview>
    );
  }
}
