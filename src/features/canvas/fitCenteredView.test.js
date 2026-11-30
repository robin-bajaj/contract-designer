import test from 'node:test'
import assert from 'node:assert/strict'
import { fitCenteredView } from './fitCenteredView.js'

test('fits wide graph and centers every contract within canvas margins', () => {
  const view = fitCenteredView({ a: { x: 100, y: 40 }, b: { x: 1000, y: 400 } }, 800, 600, 202, 150)
  assert.ok(view.scale < 1)
  const left = view.x + 100 * view.scale
  const right = view.x + 1202 * view.scale
  assert.ok(left >= 39 && right <= 761)
  assert.ok(Math.abs((left + right) / 2 - 400) < 0.001)
})

test('small graph opens at 100% with center alignment', () => {
  assert.deepEqual(fitCenteredView({ a: {x: 100, y: 100} }, 800, 600, 200, 150),
    { scale: 1, x: 200, y: 125 })
})

test('zero-sized canvas is not positioned prematurely', () => {
  assert.equal(fitCenteredView({a: {x: 0, y: 0}}, 0, 400, 200, 150), null)
})
