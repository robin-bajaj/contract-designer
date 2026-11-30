/** Deterministic, dependency-free layered positions for contract inheritance. */
export const NODE_WIDTH = 202
export const NODE_HEIGHT = 150
export const X_GAP = 54
export const Y_GAP = 110

/** Match the exact version pinned in uses, not the latest contract with the same name. */
const contractKey = c => `${c.name}@${Number(c.version)}`
const findParent = (byKey, child) => child.uses
  ? byKey.get(`${child.uses.name}@${Number(child.uses.version)}`)
  : undefined

export function createLineageLayout(contracts) {
  // A compact, deterministic forest: roots in columns, direct children
  // centered below their actual pinned parent version, no overlapping nodes.
  const ordered = [...contracts].sort((a, b) =>
    a.name.localeCompare(b.name) || Number(a.version) - Number(b.version) ||
    String(a.id).localeCompare(String(b.id)))
  const byKey = new Map(ordered.map(c => [contractKey(c), c]))
  const byId = new Map(ordered.map(c => [c.id, c]))
  const parent = new Map()
  for (const c of ordered) {
    const candidate = findParent(byKey, c)
    if (candidate && candidate.id !== c.id) parent.set(c.id, candidate.id)
  }

  // Defensive cycle cleanup for malformed drafts: promote one node per cycle
  // to a root so every block still receives a visible, unique position.
  for (const c of ordered) {
    const visited = new Set([c.id])
    let cursor = c.id
    while (parent.has(cursor)) {
      const next = parent.get(cursor)
      if (visited.has(next)) {
        parent.delete(cursor)
        break
      }
      visited.add(next)
      cursor = next
    }
  }
  const children = new Map(ordered.map(c => [c.id, []]))
  for (const [child, owner] of parent) children.get(owner)?.push(child)
  const roots = ordered.filter(c => !parent.has(c.id)).map(c => c.id)
  const widthMemo = new Map()
  const subtreeWidth = id => {
    if (widthMemo.has(id)) return widthMemo.get(id)
    const descendants = children.get(id) || []
    const total = descendants.reduce((w, child) => w + subtreeWidth(child), 0) +
      Math.max(0, descendants.length - 1) * X_GAP
    const width = Math.max(NODE_WIDTH, total)
    widthMemo.set(id, width)
    return width
  }
  const totalWidth = roots.reduce((sum, id) => sum + subtreeWidth(id), 0) +
    Math.max(0, roots.length - 1) * (X_GAP + 35)
  const width = Math.max(680, totalWidth + 120)
  const positions = {}
  let maxDepth = 0
  function arrange(id, left, depth) {
    maxDepth = Math.max(maxDepth, depth)
    const allocated = subtreeWidth(id)
    positions[id] = { x: left + (allocated - NODE_WIDTH) / 2,
      y: 66 + depth * (NODE_HEIGHT + Y_GAP) }
    const descendants = children.get(id) || []
    const used = descendants.reduce((sum, child) => sum + subtreeWidth(child), 0) +
      Math.max(0, descendants.length - 1) * X_GAP
    let cursor = left + (allocated - used) / 2
    for (const child of descendants) {
      arrange(child, cursor, depth + 1)
      cursor += subtreeWidth(child) + X_GAP
    }
  }
  let cursor = (width - totalWidth) / 2
  for (const root of roots) {
    arrange(root, cursor, 0)
    cursor += subtreeWidth(root) + X_GAP + 35
  }
  return { positions, width,
    height: Math.max(430, 66 + (maxDepth + 1) * (NODE_HEIGHT + Y_GAP)) }
}

// Shape-bound connector geometry, similar to Excalidraw arrows.
// An endpoint is found where the center-to-center ray hits the edge of each
// rectangle. Unlike fixed bottom/top ports, it follows the nearest facing
// sides as the cards move around each other.
const SOURCE_GAP = 3
const TARGET_GAP = 9

function attachToRectangle(rect, towardX, towardY) {
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  const hw = rect.width / 2
  const hh = rect.height / 2
  const dx = towardX - x
  const dy = towardY - y

  // Overlapping centers are degenerate. Choose bottom until the user moves
  // either card, at which point their actual relative direction is used.
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return { x, y: y + hh, nx: 0, ny: 1, side: 'bottom' }
  }

  const tx = Math.abs(dx) < 0.001 ? Infinity : hw / Math.abs(dx)
  const ty = Math.abs(dy) < 0.001 ? Infinity : hh / Math.abs(dy)
  const t = Math.min(tx, ty)

  if (tx < ty) {
    const nx = Math.sign(dx)
    return { x: x + dx * t, y: y + dy * t, nx, ny: 0, side: nx > 0 ? 'right' : 'left' }
  }
  const ny = Math.sign(dy)
  return { x: x + dx * t, y: y + dy * t, nx: 0, ny, side: ny > 0 ? 'bottom' : 'top' }
}

/**
 * Return a straight, shape-bound arrow between two actual rendered rectangles.
 * Coordinates are pixel coordinates; gap keeps the marker away from borders.
 * Arrows are independent of node drag, zoom, pan, and relative orientation.
 */
export function boundArrowBetween(parentRect, childRect) {
  const a = { left: parentRect.left, top: parentRect.top,
    width: parentRect.width, height: parentRect.height }
  const b = { left: childRect.left, top: childRect.top,
    width: childRect.width, height: childRect.height }
  if (![a.left,a.top,a.width,a.height,b.left,b.top,b.width,b.height].every(Number.isFinite)
      || a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return null

  const ax = a.left + a.width / 2, ay = a.top + a.height / 2
  const bx = b.left + b.width / 2, by = b.top + b.height / 2
  const from = attachToRectangle(a, bx, by)
  const to = attachToRectangle(b, ax, ay)
  const start = { x: from.x + from.nx * SOURCE_GAP, y: from.y + from.ny * SOURCE_GAP }
  const end = { x: to.x + to.nx * TARGET_GAP, y: to.y + to.ny * TARGET_GAP }

  // When the cards physically overlap, keep the arrow from turning around.
  // A zero-length/negative-length connector is hidden until separated.
  const forward = (end.x - start.x) * (bx - ax) + (end.y - start.y) * (by - ay)
  if (forward <= 1) return null

  return { start, end, fromSide: from.side, toSide: to.side,
    path: `M ${start.x} ${start.y} L ${end.x} ${end.y}` }
}

export function lineageEdges(contracts, positions) {
  const byKey = new Map(contracts.map(c => [contractKey(c), c]))
  return contracts.flatMap(child => {
    if (!child.uses) return []
    const parent = findParent(byKey, child)
    if (!parent || !positions[parent.id] || !positions[child.id]) return []
    const a = positions[parent.id], b = positions[child.id]
    const arrow = boundArrowBetween(
      {left:a.x,top:a.y,width:NODE_WIDTH,height:NODE_HEIGHT},
      {left:b.x,top:b.y,width:NODE_WIDTH,height:NODE_HEIGHT},
    )
    return arrow ? [{id:`${parent.id}->${child.id}`,from:parent.id,to:child.id,...arrow}] : []
  })
}

/**
 * Screen-space bounds from rendered cards, not guessed world coordinates.
 * Every edge is pinned to the exact parent name+version in uses.
 */
export function lineageEdgesFromRects(contracts, cardRects, viewportRect) {
  const byKey = new Map(contracts.map(c => [contractKey(c), c]))
  return contracts.flatMap(child => {
    if (!child.uses) return []
    const parent = findParent(byKey, child)
    const a = parent && cardRects[parent.id]
    const b = cardRects[child.id]
    if (!a || !b) return []

    const arrow = boundArrowBetween(
      {left:a.left - viewportRect.left,top:a.top - viewportRect.top,width:a.width,height:a.height},
      {left:b.left - viewportRect.left,top:b.top - viewportRect.top,width:b.width,height:b.height},
    )
    return arrow ? [{id:`${parent.id}->${child.id}`,from:parent.id,to:child.id,...arrow}] : []
  })
}
