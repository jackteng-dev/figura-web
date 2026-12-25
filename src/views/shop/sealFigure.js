import * as T from 'three'
// Moss Harbor Pilot. Units are local to the presentation, not production dimensions.
export function sealFigure({ group, mesh, mat, gold, pale, ball, part, spread, surface, tuft, wire, compass }) {
  const tau = Math.PI * 2,
    { sin, cos, sqrt } = Math
  const sea = mat(0x297675, 0.08, 0.59),
    chin = mat(0xf6e2bf, 0.04, 0.67),
    spot = mat(0xa8c4a3, 0.03, 0.64),
    coffee = mat(0x35201d, 0.14, 0.31),
    leather = mat(0x633a2a, 0.05, 0.65),
    seam = mat(0xe4ac62, 0.28, 0.6),
    eye = mat(0x190e0a, 0.07, 0.15),
    glint = mat(0xffffff, 0.1, 0.19)
  const base = part('Reef', 0, 0, 0, 0, -1.53, 0)
  const torso = part('Body', 0, 0, 0, 0, 0.16, 0)
  const head = part('Head', 0, 2.23, 0.438, 0, 0, 0)
  spread(head, -0.34, 1.64)
  head.rotation.set(-0.16, 0.37, 0)
  const harness = part('Harness', 0, 0, 0, 0, 0, 0)
  spread(harness, 0.15, 1.02)
  const medal = part('Compass', 0.12, 1.042, 1.365, 0, 0, 0)
  spread(medal, -1.42, 0.84)
  const dial = group(medal)
  dial.scale.setScalar(0.314)
  const update = compass(dial)
  wire(
    harness,
    gold,
    0.03,
    [0.09, 1.43, 1.078],
    [0.105, 1.409, 1.225],
    [0.116, 1.333, 1.146],
    [0.123, 1.381, 1.056],
  )
  const tail = part('Rear flippers', 0, 0, 0, 0, 0, 0)
  spread(tail, 1.57, 0.77)
  // A continuous, curved neck and a pale belly tinted along the front.
  function coat(parent, point, start) {
    const paint = mat(0xffffff, 0.05, 0.58)
    paint.vertexColors = true
    const obj = surface(parent, paint, point, 96, 52)
    const colors = [],
      uv = obj.geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const y = uv.getY(i),
        edge = start + 0.57 * (y - 0.16)
      const q = T.MathUtils.smoothstep(cos(tau * uv.getX(i)), edge - 0.125, edge + 0.095)
      colors.push(...sea.color.clone().lerp(chin.color, q).toArray())
    }
    obj.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  }
  const outline = new T.CatmullRomCurve3(
    [
      [0, 0.04, -0.29],
      [0.74, 0.1, -0.27],
      [0.836, 0.48, -0.165],
      [0.713, 1.06, 0.14],
      [0.562, 1.49, 0.302],
      [0.537, 1.799, 0.389],
      [0.36, 1.91, 0.42],
      [0, 1.96, 0.42],
    ].map((p) => new T.Vector3(...p)),
  )
  const skin = (u, v, d = 0) => {
    const q = outline.getPoint(v)
    return [(q.x + d) * sin(tau * u), q.y, q.z + (q.x * (1.24 + 0.32 * (1 - v)) + d) * cos(tau * u)]
  }
  coat(torso, skin, 0.38)
  const scalp = (u, v, d = 0) => {
    const a = tau * u,
      b = (v - 0.5) * Math.PI,
      r = cos(b)
    return [(0.754 + d) * sin(a) * r, (0.682 + d) * sin(b), (0.725 + d) * cos(a) * r]
  }
  coat(head, scalp, 0.565)
  const neck = (u, v, r = 0) => {
    let a = u * tau
    return [(0.626 + r) * sin(a), 1.404 + 0.235 * v - 0.082 * cos(a), 0.337 + (0.777 + r) * cos(a)]
  }
  surface(harness, leather, neck, 88, 10)
  for (const edge of [0.09, 0.91]) {
    wire(harness, coffee, 0.024, ...Array.from({ length: 57 }, (_, i) => neck(i / 56, edge)))
    for (let i = 0; i < 44; i++)
      wire(harness, seam, 0.005, neck(i / 44, edge, 0.026), neck((i + 0.54) / 44, edge, 0.026))
  }
  for (const s of [-1, 1]) {
    const flipper = part(s > 0 ? 'Left fin' : 'Right fin', 0, 0, 0, 0, 0, 0)
    spread(flipper, s > 0 ? 1.64 : -1.213, -0.905)
    const axis = new T.CatmullRomCurve3(
      [
        [0.446, 1.07, 0.491],
        [0.666, 0.785, 0.566],
        [0.756, 0.53, 0.682],
        [0.807, 0.201, 0.838],
        [0.914, 0.119, 1.144],
        [1.06, 0.118, 1.31],
      ].map(([x, y, z]) => new T.Vector3(x * s, y, z)),
    )
    function fin(u, v, r = 0) {
      const p = axis.getPoint(v),
        a = tau * u,
        rad = 0.263 * (1 - 0.39 * v) + r
      return [p.x + rad * sin(a) * (1 + 0.63 * v), p.y + rad * cos(a) * v * 0.58, p.z + cos(a) * rad * (1 - v)]
    }
    surface(flipper, sea, fin, 42, 24)
    ball(flipper, sea, s * 0.446, 1.07, 0.491, 0.264, 0.151, 0.264)
    for (let i = -1; i <= 1; i++) {
      ball(
        flipper,
        sea,
        (1.015 + i * 0.149) * s,
        0.112,
        1.292 - i * 0.071,
        0.129,
        0.113,
        0.294 - 0.027 * Math.abs(i),
      ).rotation.y = s * 0.427
      ball(
        tail,
        sea,
        (0.39 + 0.109 * i) * s,
        0.127,
        -1.261 + 0.046 * i,
        0.182,
        0.154,
        0.524 + 0.057 * i,
      ).rotation.y = -0.44 * s
    }
    for (let i = 0; i < 9; i++) {
      const patch = i < 4 ? scalp : skin,
        host = i < 4 ? head : torso,
        a = 0.26 + (0.16 * ((i * 11) % 9)) / 9,
        b = i < 4 ? 0.452 + 0.085 * i : 0.225 + 0.033 * (i - 4)
      surface(
        host,
        spot,
        (u, v) => patch(0.5 + s * (a - 0.5 + 0.009 * sin(u * tau) * v), b + 0.029 * cos(u * tau) * v, 0.006),
        18,
        3,
      )
    }
    for (let i = 0; i < 4; i++)
      surface(
        flipper,
        spot,
        (u, v) =>
          fin(
            s * (0.133 + i * 0.025 + 0.021 * sin(tau * u) * v),
            0.205 + 0.056 * i + 0.032 * cos(tau * u) * v,
            0.007,
          ),
        18,
        3,
      )
    // Brass strap hardware.
    const belt = (u, t, d = 0) =>
      skin(
        0.5 + s * (0.154 + 0.14 * t + 0.04 * sin(t * Math.PI) + 0.034 * (u - 0.5) - 0.5),
        0.221 + 0.452 * t,
        d + 0.022,
      )
    surface(harness, leather, belt, 10, 36)
    for (let side of [0.04, 0.96])
      wire(harness, coffee, 0.016, ...Array.from({ length: 28 }, (_, k) => belt(side, k / 27, 0.008)))
    wire(
      harness,
      gold,
      0.03,
      ...[
        [0, 0.43],
        [1, 0.43],
        [1, 0.585],
        [0, 0.585],
        [0, 0.43],
      ].map(([u, t]) => belt(u, t, 0.032)),
    )
    ball(harness, gold, 0.578 * s, 1.49, 0.644, 0.068)
    // Domed eyes, eyebrow, muzzle dots and whiskers.
    const socket = group(head)
    socket.position.set(0.353 * s, 0.104, 0.608)
    socket.rotation.y = 0.47 * s
    ball(socket, coffee, 0, 0.009, 0.002, 0.159, 0.145, 0.074)
    ball(socket, chin, 0, -0.006, 0.017, 0.148, 0.135, 0.072)
    ball(socket, eye, -0.016 * s, 0.015, 0.061, 0.117, 0.121, 0.074)
    ball(socket, glint, -0.046, 0.064, 0.119, 0.028, 0.028, 0.013)
    ball(socket, chin, 0.012 * s, 0.229, -0.059, 0.115, 0.032, 0.041).rotation.z = -s * 0.29
    ball(head, chin, 0.142 * s, -0.072, 0.675, 0.216, 0.17, 0.155)
    for (let i = 0; i < 4; i++)
      ball(head, coffee, s * (0.119 + 0.048 * i), -0.029 - 0.037 * (i % 2), 0.833 - 0.012 * i, 0.008)
    for (let i = 0; i < 3; i++) {
      const h = -0.024 - i * 0.055
      tuft(
        head,
        chin,
        [
          [0.231 * s, h, 0.79],
          [0.528 * s, h + 0.035 - i * 0.027, 0.881],
          [0.735 * s, h - 0.031 - i * 0.073, 0.936],
        ],
        0.014,
      )
    }
    wire(
      head,
      coffee,
      0.01,
      [0, -0.105, 0.797],
      [0.073 * s, -0.172, 0.803],
      [0.187 * s, -0.223, 0.737],
      [0.262 * s, -0.176, 0.747],
    )
  }
  ball(head, coffee, 0, 0.067, 0.813, 0.117, 0.077, 0.066)
  wire(head, coffee, 0.011, [0, 0.034, 0.85], [0, -0.044, 0.828], [0, -0.104, 0.799])
  for (const s of [1, -1]) ball(head, eye, 0.063 * s, 0.052, 0.866, 0.024, 0.016, 0.014)
  // Layered coastal rock, kelp and barnacles.
  const rock = [mat(0x615d55, 0.11, 0.87), mat(0x87796a, 0.08, 0.87), mat(0x524e49, 0.09, 0.91)]
  const moss = mat(0x899622, 0.06, 0.59)
  const boulder = new T.DodecahedronGeometry(1, 0)
  mesh(base, new T.CylinderGeometry(1.591, 1.73, 0.689, 24), rock[0], 0, -0.368)
  for (let i = 0; i < 18; i++) {
    const a = (tau * i) / 18
    const b = mesh(base, boulder, rock[i % 3], 1.382 * sin(a), -0.362, 1.382 * cos(a))
    b.scale.set(0.47, 0.37, 0.49)
    b.rotation.y = i * 1.348
    if (i % 3 === 0) {
      for (let n = 0; n < 5; n++) {
        const angle = a + 0.074 * n
        surface(
          base,
          moss,
          (u, v) => {
            const h = angle + 0.079 * (2 * u - 1) * sin(v * 3.14),
              r = 1.775 + 0.072 * sin(2 * v + n) + 0.043 * cos(13 * u + 3 * v)
            return [r * sin(h), -0.662 + v * (0.298 + 0.237 * sin(n)) + 0.069 * sin(u * 7), r * cos(h)]
          },
          21,
          9,
        )
      }
      for (let k = 0; k < 3; k++) {
        let q = a - 0.046 * k
        ball(base, chin, 1.731 * sin(q), -0.326 + k * 0.081, 1.731 * cos(q), 0.079)
        ball(base, coffee, 1.779 * sin(q), -0.27 + k * 0.081, 1.779 * cos(q), 0.028)
      }
    }
  }
  return {
    y: 1.012,
    lift: 0.18,
    z: 0.085,
    frame: [4.68, 8.19, 5.06, 8.52],
    anchors: [
      [0, 0, 0],
      null,
      [0, -0.4, 0],
      [0, 1.45, 0.5],
      [0, 0, 0],
      [0, 0.19, -1.25],
      [-0.64, 0.67, 0.41],
      [0.64, 0.67, 0.41],
    ],
    animate(t, on, fx) {
      update(0, 0.24, on, fx)
      dial.rotation.x = -0.19
      medal.rotation.y = 0.21
    },
  }
}
