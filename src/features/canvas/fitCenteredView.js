/** Fit a positioned contract graph inside the visible viewport without moving nodes. */
export function fitCenteredView(positions, viewportWidth, viewportHeight, nodeWidth, nodeHeight, padding = 40) {
  const pts = Object.values(positions)
  if (!pts.length || viewportWidth <= 0 || viewportHeight <= 0) return null
  const left = Math.min(...pts.map(p => p.x))
  const top = Math.min(...pts.map(p => p.y))
  const right = Math.max(...pts.map(p => p.x + nodeWidth))
  const bottom = Math.max(...pts.map(p => p.y + nodeHeight))
  const availableWidth = Math.max(1, viewportWidth - padding * 2)
  const availableHeight = Math.max(1, viewportHeight - padding * 2)
  const scale = Math.min(1, availableWidth / Math.max(1, right - left), availableHeight / Math.max(1, bottom - top))
  return {
    scale,
    x: (viewportWidth - (left + right) * scale) / 2,
    y: (viewportHeight - (top + bottom) * scale) / 2,
  }
}
