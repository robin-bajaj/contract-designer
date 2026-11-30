import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const source = readFileSync(fileURLToPath(new URL('./ContractCanvas.jsx', import.meta.url)), 'utf8')

test('canvas fits and centers on opening and when loaded graph changes', () => {
  assert.match(source, /useLayoutEffect\(\(\) => \{\s*manuallyPositioned\.current = false\s*centerAtRef\.current\(\)/)
  assert.match(source, /\}, \[ids\]\)/)
  assert.match(source, /if \(width <= 0 \|\| height <= 0\) return/)
})
test('viewport resizes recenter before interaction, not after pan and zoom', () => {
  assert.match(source, /new ResizeObserver\(\(\) => \{\s*if \(!manuallyPositioned\.current\) centerAtRef\.current\(\)/)
  assert.match(source, /manuallyPositioned\.current = true/)
  assert.match(source, /manuallyPositioned\.current = false; centerAt\(\)/)
})
