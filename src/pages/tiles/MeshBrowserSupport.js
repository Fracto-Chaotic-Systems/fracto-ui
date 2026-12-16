/** HTTP lab browsers need worker/compression APIs, not secure-context crypto. */
export const mesh_browser_supported = (platform = globalThis) => Boolean(
  platform.Worker && platform.CompressionStream && platform.AbortSignal?.timeout,
);
