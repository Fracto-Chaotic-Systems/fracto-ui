/** HTTP lab browsers need worker/compression APIs, not secure-context crypto. */
export const mesh_browser_supported = (platform = globalThis) => Boolean(
  platform.Worker && platform.CompressionStream && platform.AbortSignal?.timeout,
);

export function assigned_meshes_complete(s) {
  if (
    !s.v3_operator ||
    s.job ||
    s.assignment_pending ||
    !s.assigned_levels?.length
  )
    return false;
  return s.assigned_levels.every((level) => {
    const row = s.level_inventory?.find((entry) => entry.level === level);
    return (
      row?.ready > 0 &&
      row.ready === s.fresh?.counts?.[level] &&
      !row.invalid &&
      !row.stale
    );
  });
}
