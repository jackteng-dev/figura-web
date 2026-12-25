import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { buildFigure, meshKit } from '../src/views/shop/figureRig.js'
import { catFigure } from '../src/views/shop/catFigure.js'
import { sealFigure } from '../src/views/shop/sealFigure.js'
import { camelFigure } from '../src/views/shop/camelFigure.js'

for (const [model, count] of [
  [catFigure, 10],
  [sealFigure, 8],
  [camelFigure, 12],
] as const) {
  test(model.name + ' separates every part and reassembles without drift', () => {
    const owned = new Set<{ dispose(): void }>()
    const helpers = meshKit(owned)
    const root = new Group()
    // Isolate the figure rig from the canvas textures of the accessory renderers.
    const accessory = () => () => {}
    const draw = buildFigure(root, model, {
      ...helpers,
      owned,
      lantern: accessory,
      compass: accessory,
      glass: accessory,
      ...Object.fromEntries(['gold', 'pale', 'teal', 'bronze', 'silk'].map((k) => [k, helpers.mat(0xffffff)])),
    })
    const pose = (t: number) => {
      const frame = draw(t, 0, true, 0, 0)
      assert.ok(frame.length === 4 && frame.every((v: number) => v > 0 && Number.isFinite(v)))
      root.updateMatrixWorld()
      root.traverse((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
      return root.children[0].children.filter((o) => o.name).map((o) => o.position.clone())
    }
    const initial = pose(0)
    assert.equal(initial.length, count)
    const end = pose(1)
    const mid = pose(0.5)
    initial.forEach((v, i) => {
      assert.ok(v.distanceTo(end[i]) > 0.1)
      assert.ok(v.clone().lerp(end[i], 0.5).distanceTo(mid[i]) < 1e-6)
    })
    draw(0.67, Math.PI, false, 1, 0.5)
    assert.deepEqual(pose(0), initial)
    for (const item of owned) item.dispose()
  })
}
