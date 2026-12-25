import * as T from 'three'
const V = (...a) => new T.Vector3(...a),
  sin = Math.sin,
  cos = Math.cos,
  pi = Math.PI
// Every part moves from its original local transform, even when the user
// interrupts a transition. The spread is designed for a three-quarter view.
export function buildFigure(node, create, kit) {
  const { mesh, group, owned } = kit
  const center = group(node),
    joints = []

  const ballGeo = new T.SphereGeometry(1, 48, 32)
  function ball(p, m, x, y, z, a, b = a, c = a) {
    const o = mesh(p, ballGeo, m, x, y, z)
    o.scale.set(a, b, c)
    return o
  }
  function wire(p, m, r, ...pts) {
    const curve = new T.CatmullRomCurve3(pts.map((t) => V(...t)))
    return mesh(p, new T.TubeGeometry(curve, Math.min(100, pts.length * 6), r, 9), m)
  }
  function surface(p, m, fn, n = 32, k = 18) {
    const pts = [],
      idx = [],
      uv = []
    for (let j = 0; j <= k; j++)
      for (let i = 0; i <= n; i++) {
        pts.push(...fn(i / n, j / k))
        uv.push(i / n, j / k)
        if (i < n && j < k) {
          const a = j * (n + 1) + i,
            b = a + n + 1
          idx.push(a, a + 1, b, b, a + 1, b + 1)
        }
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    m.side = T.DoubleSide
    return mesh(p, g, m)
  }
  function part(name, x, y, z, dx, dy, dz) {
    const p = group(center)
    p.name = name
    p.position.set(x, y, z)
    joints.push({ p, base: p.position.clone(), delta: V(dx, dy, dz) })
    return p
  }
  function mark(p, m, point, x, y, dir, len, width) {
    surface(
      p,
      m,
      (a, b) => {
        const r = (a * 2 - 1) * sin(b * pi) * width * (0.46 + b)
        return point(x + sin(dir) * len * b + r * cos(dir), y + cos(dir) * len * b - r * sin(dir))
      },
      6,
      20,
    )
  }

  function spread(p, x, y, z = 0) {
    const j = joints.find((j) => j.p === p)
    j.delta.set(0.652 * x + 0.758 * z, y, -0.758 * x + 0.652 * z)
  }
  function mount(p, x, y, z) {
    const g = group(p)
    g.position.set(x, y, z)
    return g
  }
  function ovalBand(p, m, x, y, z, rx, rz, width, tilt = 0) {
    return wire(
      p,
      m,
      width,
      ...Array.from({ length: 51 }, (_, i) => {
        const a = (i * pi) / 25
        return [x + rx * sin(a), y + tilt * cos(a), z + rz * cos(a)]
      }),
    )
  }
  // Tapered tuft or whisker with a curved centreline.
  function tuft(p, m, pts, r, flat = 1) {
    const path = new T.CatmullRomCurve3(pts.map((v) => V(...v)))
    const frames = path.computeFrenetFrames(20, false)
    surface(
      p,
      m,
      (u, v) => {
        const i = Math.round(20 * v),
          width = r * (1 - v) ** 0.63
        return path
          .getPointAt(v)
          .addScaledVector(frames.normals[i], width * sin(2 * pi * u))
          .addScaledVector(frames.binormals[i], width * flat * cos(2 * pi * u))
          .toArray()
      },
      14,
      20,
    )
  }
  function pin(p, m, x, y, z, r) {
    const o = mesh(p, new T.OctahedronGeometry(r), m, x, y, z)
    o.scale.z = 0.38
    return o
  }
  const spec = create({
    ...kit,
    center,
    joints,
    part,
    spread,
    ball,
    wire,
    mark,
    surface,
    mount,
    ovalBand,
    tuft,
    pin,
  })
  const lineMat = new T.LineDashedMaterial({
    color: 0xffd598,
    transparent: true,
    opacity: 0.52,
    dashSize: 0.069,
    gapSize: 0.046,
    depthWrite: false,
  })
  owned.add(lineMat)
  const guides = joints.flatMap(({ base, delta }, i) => {
    if (!spec.anchors[i]) return []
    const pos = base.clone().add(V(...spec.anchors[i]))
    const geo = new T.BufferGeometry().setFromPoints([V(0, 0, 0), delta])
    owned.add(geo)
    const line = new T.Line(geo, lineMat)
    line.position.copy(pos)
    line.computeLineDistances()
    center.add(line)
    return [line]
  })
  return (t, yaw, on, fx, pitch) => {
    center.position.set(0, -spec.y - spec.lift * t, spec.z)
    node.rotation.set(0.111 + pitch, -0.86 + yaw, 0, 'XYZ')
    for (const { p, base, delta } of joints) p.position.copy(base).addScaledVector(delta, t)
    for (const line of guides) {
      line.visible = t > 0.23
      line.scale.setScalar(t)
    }
    lineMat.opacity = 0.52 * t
    spec.animate(t, on, fx)
    return spec.frame
  }
}

// Shared geometry helpers are also usable without a WebGL context.
export function meshKit(owned) {
  const group = (parent) => {
    const g = new T.Group()
    parent.add(g)
    return g
  }
  function mat(color, metalness = 0.6, roughness = 0.31) {
    const m = new T.MeshStandardMaterial({ color, metalness, roughness })
    owned.add(m)
    return m
  }
  function mesh(parent, geo, m, x = 0, y = 0, z = 0) {
    owned.add(geo)
    owned.add(m)
    let o = new T.Mesh(geo, m)
    if (m.isMeshStandardMaterial && !m.transparent) o.castShadow = o.receiveShadow = true
    o.position.set(x, y, z)
    parent.add(o)
    return o
  }
  const ring = (p, y, r, t, m) => mesh(p, new T.TorusGeometry(r, t, 12, 80), m, 0, y).rotateX(Math.PI / 2)
  const lathe = (p, a, m) =>
    mesh(
      p,
      new T.LatheGeometry(
        a.map(([r, y]) => new T.Vector2(r, y)),
        80,
      ),
      m,
    )
  return { mesh, group, mat, ring, lathe }
}
