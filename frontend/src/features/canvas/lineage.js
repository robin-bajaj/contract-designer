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
 * Multi-child hierarchy routing: one vertical stem from the parent's bottom,
 * a shared horizontal branch and short vertical arrow drops into child tops.
 * Reverts to individually shape-bound arrows whenever cards are manually
 * dragged out of an orderly below-parent hierarchy.
 */
export function branchConnectors(parentId, parentRect, childRects) {
  if (!parentRect || childRects.length < 2) return null
  const a = parentRect
  const parentX = a.left + a.width / 2
  const bottom = a.top + a.height
  const children = childRects.map(({ id, rect }) => ({
    id, x: rect.left + rect.width / 2, top: rect.top, rect,
  }))
  const nearestTop = Math.min(...children.map(child => child.top))
  if (nearestTop - bottom < 56 ||
    !children.every(c => [c.x, c.top, c.rect.width, c.rect.height].every(Number.isFinite) &&
      c.rect.width > 0 && c.rect.height > 0)) return null

  // Only use a shared bus for a stable top-down layout. If the parent has
  // been dragged far away from its children, individual dynamic arrows work better.
  const xs = children.map(child => child.x)
  const minX = Math.min(...xs), maxX = Math.max(...xs)
  if (parentX < minX - a.width || parentX > maxX + a.width) return null

  const busY = bottom + Math.min(48, (nearestTop - bottom) * 0.48)
  const stemStartY = bottom + 3
  const dropEndOffset = 7
  const routes = [{
    id: parentId + '->shared-branch',
    from: parentId, to: null, marker: false,
    path: `M ${parentX} ${stemStartY} V ${busY} M ${minX} ${busY} H ${maxX}`,
  }]
  for (const child of children) {
    routes.push({
      id: parentId + '->' + child.id,
      from: parentId, to: child.id,
      fromSide: 'bottom', toSide: 'top', marker: true,
      path: `M ${child.x} ${busY} V ${child.top - dropEndOffset}`,
    })
  }
  return routes
}

/**
 * Screen-space bounds from rendered cards, not guessed world coordinates.
 * Every edge is pinned to the exact parent name+version in uses.
 */
export function lineageEdgesFromRects(contracts, cardRects, viewportRect) {
  const byKey = new Map(contracts.map(c => [contractKey(c), c]))
  const childGroups = new Map()
  for (const child of contracts) {
    if (!child.uses) continue
    const parent = findParent(byKey, child)
    if (!parent || !cardRects[parent.id] || !cardRects[child.id]) continue
    if (!childGroups.has(parent.id)) childGroups.set(parent.id, [])
    childGroups.get(parent.id).push(child)
  }
  const localRect = rect => ({
    left: rect.left - viewportRect.left,
    top: rect.top - viewportRect.top,
    width: rect.width,
    height: rect.height,
  })
  const routes = []
  for (const [parentId, children] of childGroups) {
    const a = localRect(cardRects[parentId])
    const grouped = branchConnectors(parentId, a, children.map(child => ({
      id: child.id,
      rect: localRect(cardRects[child.id]),
    })))
    if (grouped) {
      routes.push(...grouped)
      continue
    }
    for (const child of children) {
      const b = localRect(cardRects[child.id])
      const arrow = boundArrowBetween(a, b)
      if (arrow) routes.push({
        id: parentId + '->' + child.id, from: parentId, to: child.id,
        marker: true, ...arrow,
      })
    }
  }
  return routes
}
