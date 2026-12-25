import * as T from 'three'
export function catFigure({
  group,
  mesh,
  mat,
  lathe,
  ring,
  gold,
  pale,
  bronze,
  silk,
  lantern,
  ball,
  surface,
  part,
  wire,
  mark,
  joints,
}) {
  const TAU = 2 * Math.PI
  const V = (...a) => new T.Vector3(...a),
    sin = Math.sin,
    cos = Math.cos,
    pi = Math.PI,
    sq = Math.sqrt,
    pow = Math.pow
  const fur = mat(0x212138, 0.14, 0.66),
    blue = mat(0x232137, 0.13, 0.57),
    dark = mat(0x100e1c, 0.25, 0.5),
    joint = mat(0x392337, 0.4, 0.47),
    lace = mat(0xe89142, 0.5, 0.48),
    leaf = mat(0xffc574, 0.53, 0.39),
    coat = mat(0x8e2d23, 0.12, 0.52),
    orange = mat(0xb24a22, 0.09, 0.53),
    pink = mat(0xba573c, 0.15, 0.59),
    wood = mat(0x60322d, 0.31, 0.5),
    nut = mat(0xd29442, 0.6, 0.33)

  const skull = part('頭部', 0, 2.155, 0.883, -0.44, 1.756, 0.62)
  skull.rotation.y = 0.555
  const skullRadius = (y) => sq(Math.max(0, 1 - (y / 0.775) ** 2))
  const headW = (y) => 0.982 + 0.09 * Math.exp(-((y + 0.16) ** 2) / 0.012) - 0.055 * y
  const headZ = (x, y) => 0.805 * sq(Math.max(0, skullRadius(y) ** 2 - (x / headW(y)) ** 2))
  surface(
    skull,
    fur,
    (u, v) => {
      const a = TAU * u,
        b = (v - 0.5) * pi,
        y = 0.775 * sin(b)
      return [sin(a) * cos(b) * headW(y), y, 0.805 * cos(a) * cos(b)]
    },
    112,
    80,
  )
  const decal = (x, y) => [x, y, headZ(x, y) + 0.009]
  for (const s of [1, -1]) {
    const ear = group(skull)
    ear.scale.x = s
    const earPos = (t, r) => [
      0.642 + 0.237 * t + (0.367 * (1 - t) ** 0.664 + 0.008) * r,
      0.193 + 0.986 * t - 0.09 * r * (1 - t),
      0.008 - 0.1 * t,
    ]
    surface(
      ear,
      blue,
      (u, v) => {
        const [x, y, z] = earPos(v, cos(u * TAU))
        return [x, y, z + sin(u * TAU) * 0.328 * (1 - v) ** 0.54]
      },
      56,
      35,
    )
    const inner = (u, v) => {
      let t = 0.123 + 0.773 * v
      let r = (u * 2 - 1) * 0.76 * (1 - 0.28 * v) + 0.015
      let [x, y, z] = earPos(t, r)
      return [x, y, z + sq(1 - r * r) * 0.328 * (1 - t) ** 0.54 + 0.008]
    }
    surface(ear, pink, inner)
    surface(ear, leaf, (u, v) => {
      let q = inner(u, 0.59 + 0.41 * v - 0.172 * Math.max(0, 1 - 3.2 * Math.abs(0.27 - u)) * (1 - v))
      q[2] += 0.006
      return q
    })
    // eyelid and a slightly domed amber eye, fitted to the curved head
    const eye = (u, v, r, offset) => {
      const w = 2 * u - 1,
        shape = pow(Math.max(0, 1 - w * w), 0.77)
      const x = 0.452 + 0.314 * r * w
      const y = 0.026 + 0.09 * w + 0.207 * r * (v * 2 - 1) * shape + 0.018 * sin(pi * u)
      return [x * s, y, headZ(x, y) + offset + 0.046 * sin(pi * u) * sin(pi * v)]
    }
    surface(skull, dark, (u, v) => eye(u, v, 1.095, 0.009), 48, 30)
    const paint = new T.ShaderMaterial({
      uniforms: { flip: { value: s } },
      vertexShader: `
 varying vec2 t;void main(){t=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
 uniform float flip;varying vec2 t;void main(){
  float x=2.*t.x-1.;float y=(t.y*2.-1.)*pow(max(0.,1.-x*x),.77)+.57*x;
  float d=length(vec2((x+.125)*2.53,(y-.155)*.96));
  vec3 col=mix(vec3(1.,.87,.49),vec3(.87,.393,.038),smoothstep(-1.,1.,y));
  col=mix(col,vec3(.88,.40,.03),1.-smoothstep(.95,.99,d));
  col=mix(col,vec3(.105,.049,.071)+vec3(.19,.07,.017)*(1.-t.y),1.-smoothstep(.735,.77,d));
  col*=1.-smoothstep(.6,1.,t.y)*.53;
  col+=.16*exp(-60.*pow(t.y-.76,2.))*(1.-smoothstep(.2,.72,d));
  vec2 pt=vec2((x+.125)*flip,y);
  col=mix(col,vec3(1.,.97,.92),1.-smoothstep(.053,.072,length((pt-vec2(-.105,.396))*vec2(1.,.49))));
  col+=vec3(.6,.51,.43)*(1.-smoothstep(.023,.04,length((pt-vec2(.014,.536))*vec2(1.,.49))));
  gl_FragColor=vec4(col,1.);
 }`,
    })
    surface(skull, paint, (u, v) => eye(u, v, 1, 0.027), 56, 36)
    wire(skull, dark, 0.022, ...Array.from({ length: 24 }, (_, i) => eye(i / 23, 1, 1.02, 0.034)))
    mark(skull, leaf, decal, s * 0.646, -0.179, 1.195 * s, 0.255, 0.033)
    mark(skull, leaf, decal, s * 0.627, -0.19, 1.799 * s, 0.17, 0.027)
    mark(skull, leaf, decal, s * 0.048, 0.293, 0.825 * s, 0.233, 0.044)
    wire(
      skull,
      dark,
      0.013,
      ...[
        [0, -0.205],
        [0.061, -0.232],
        [0.13, -0.231],
        [0.189, -0.202],
      ].map(([x, y]) => decal(x * s, y)),
    )
  }
  mark(skull, leaf, decal, 0, 0.305, 0.065, 0.252, 0.058)
  wire(skull, dark, 0.01, [0, -0.115, 0.817], [0, -0.21, 0.787])
  const ns = new T.Shape()
  ns.moveTo(-0.072, 0)
  ns.bezierCurveTo(-0.098, 0.038, 0.098, 0.038, 0.072, 0)
  ns.quadraticCurveTo(0, -0.105, -0.072, 0)
  let nose = mesh(
    skull,
    new T.ExtrudeGeometry(ns, { depth: 0.019, bevelThickness: 0.012, bevelSize: 0.013, bevelSegments: 5 }),
    pink,
    0,
    -0.084,
    0.795,
  )
  ball(skull, leaf, -0.018, -0.08, 0.83, 0.029, 0.007, 0.004)
  const body = part('軀幹', 0, 0, 0, 0, 0.22, 0)
  ball(body, blue, 0, 0.995, -0.03, 0.637, 0.675, 1.17)
  ball(body, fur, 0, 1.105, 0.635, 0.558, 0.586, 0.57)
  ball(body, blue, 0, 0.94, -0.679, 0.676, 0.639, 0.67)
  ball(body, wood, 0, 1.518, 0.72, 0.399, 0.21, 0.405)
  ball(skull, bronze, 0, -0.716, 0, 0.248, 0.123, 0.248)
  ring(skull, -0.77, 0.207, 0.015, gold)

  const cape = part('披肩與繫繩', 0, 0, 0, -0.604, 1.055, 0.225)
  // flared riding cape, scalloped edge sweeping over the shoulders
  const mantle = (u, t, extra = 0) => {
    const a = TAU * u,
      r = 0.44 + 0.32 * t + 0.04 * sin(3 * a) ** 2 * t
    return [
      (r + extra) * sin(a),
      1.611 - 0.359 * t - 0.05 * cos(a * 5) * t + 0.171 * t * (1 - cos(a)),
      0.683 - 0.54 * t + cos(a) * (0.48 + 0.505 * t + extra),
    ]
  }
  surface(cape, coat, (u, t) => mantle(u, t), 104, 26)
  surface(cape, nut, (u, t) => mantle(u, 0.886 + 0.114 * t, 0.006), 104, 5)
  wire(cape, leaf, 0.013, ...Array.from({ length: 81 }, (_, i) => mantle(i / 80, 1, 0.008)))
  const collar = group(cape)
  collar.position.set(0, 1.49, 0.713)
  collar.rotation.x = 0.238
  ring(collar, 0, 0.516, 0.102, coat)
  ring(collar, -0.071, 0.549, 0.039, nut)
  for (let s of [-1, 1]) {
    const flap = group(cape)
    flap.position.set(s * 0.48, 1.398, 0.927)
    flap.rotation.z = 0.41 * s
    const flapPt = (x, y, z = 0) => [x, y, 0.06 - 0.17 * y + z]
    surface(flap, nut, (u, t) => flapPt(0.37 * (u - 0.5), -0.51 * t + 0.081 * Math.abs(2 * u - 1) * t))
    surface(flap, coat, (u, t) =>
      flapPt(0.323 * (u - 0.5), -0.471 * t + 0.075 * Math.abs(2 * u - 1) * t, 0.009),
    )
    for (let q of [-0.8, 0, 0.8])
      mark(flap, leaf, (x, y) => flapPt(x, y, 0.016), 0, -0.39, q, q ? 0.149 : 0.171, 0.021)
    for (let q of [-0.85, 0, 0.85])
      mark(
        cape,
        leaf,
        (x, y) => mantle((s > 0 ? 0.283 : 0.717) + x / 5, 0.846 - y * 2, 0.013),
        0,
        0,
        q,
        q ? 0.153 : 0.18,
        0.03,
      )
  }
  const bow = group(cape)
  bow.position.set(0, 1.329, 1.298)
  for (const s of [1, -1]) {
    wire(
      bow,
      orange,
      0.027,
      [0, 0, 0],
      [s * 0.103, 0.088, 0.012],
      [s * 0.191, 0.067, 0.014],
      [s * 0.201, -0.017, 0.017],
      [s * 0.123, -0.052, 0.02],
      [0, 0, 0.023],
    )
    wire(bow, silk, 0.022, [0, 0, 0], [s * 0.084, -0.084, 0], [s * 0.094, -0.202, 0.012])
    ball(bow, nut, 0.094 * s, -0.19, 0.012, 0.056)
    const tassel = group(bow)
    tassel.position.set(s * 0.094, -0.19, 0.012)
    for (let i = 0; i < 10; i++) {
      const a = (TAU * i) / 10
      wire(
        tassel,
        i % 2 ? lace : orange,
        0.019,
        [0.017 * sin(a), -0.019, 0.017 * cos(a)],
        [0.043 * sin(a), -0.119, 0.043 * cos(a)],
        [0.067 * sin(a), -0.239, 0.067 * cos(a)],
      )
    }
  }
  ball(bow, orange, 0, 0, 0.023, 0.085, 0.075, 0.077)
  mesh(bow, new T.TorusGeometry(0.076, 0.016, 12, 32), nut, 0, 0, 0.024).rotateY(pi / 2)
  function hub(p, x, y, z, s, a) {
    const h = group(p)
    h.position.set(x, y, z)
    h.rotation.z = (-s * pi) / 2
    lathe(
      h,
      [
        [0, 0],
        [a, 0],
        [a, 0.04],
        [0.84 * a, 0.064],
        [0, 0.064],
      ],
      joint,
    )
    ring(h, 0.063, 0.76 * a, 0.012, dark)
    ball(h, nut, 0, 0.073, 0, a * 0.643, 0.024, a * 0.643)
  }
  for (const rear of [false, true])
    for (const s of [-1, 1]) {
      const x = s * (rear ? 0.503 : 0.395),
        z = rear ? -0.786 : 0.671
      const limb = part((s === 1 ? '左' : '右') + (rear ? '後腿' : '前腿'), x, 0, z, 0, 0, 0)
      const sx = (rear ? 1 : -1) * (s > 0 ? (rear ? 2.62 : 1.32) : rear ? 1.543 : 2.68),
        sz = s > 0 ? 0.485 : -0.577
      const posY = Math.abs(sx) > 2 ? -0.096 : -0.622
      joints.at(-1).delta.set(0.652 * sx + 0.758 * sz - x, posY, -0.758 * sx + 0.652 * sz - 0.196 - z)
      ball(body, joint, x * 0.8, 0.94, z, 0.267)
      const r = rear ? 0.379 : 0.286
      const upper = ball(limb, fur, 0, 0.861, 0, r, 0.463, rear ? 0.43 : 0.321)
      upper.rotation.x = rear ? -0.33 : 0.15
      const pos = rear ? -0.025 : 0.032
      ball(limb, dark, 0, 0.519, pos, 0.241, 0.179, 0.248)
      hub(limb, (rear ? 0.208 : 0.177) * s, 0.528, pos, s, 0.102)
      const shin = ball(limb, blue, 0, 0.364, 0.065, 0.211, 0.293, 0.24)
      shin.rotation.x = -0.322
      ball(limb, blue, 0, 0.161, 0.17, 0.264, 0.179, 0.326)
      for (let d = -1; d <= 1; d++) {
        const pos = 0.329 - 0.037 * Math.abs(d)
        ball(limb, fur, d * 0.137, 0.132, pos, 0.118, 0.139, 0.173)
        if (d !== 0)
          wire(
            limb,
            nut,
            0.013,
            [d * 0.081, 0.054, 0.463],
            [d * 0.081, 0.145, 0.469],
            [d * 0.079, 0.209, 0.432],
            [d * 0.077, 0.254, 0.376],
          )
      }
      if (rear) {
        const spot = (u, v) => [
          s * (r * sq(Math.max(0.01, 1 - (u / 0.427) ** 2 - (v / 0.465) ** 2)) + 0.005),
          0.861 + v * 0.945 - u * 0.324,
          u * 0.945 + v * 0.324,
        ]
        surface(
          limb,
          leaf,
          (u, v) => {
            let a = -u * TAU * 1.18 + 0.49,
              r = 0.018 + u * 0.215 + (v - 0.5) * 0.076 * sin(pi * pow(u, 0.84))
            return spot(r * cos(a), r * sin(a) + 0.028)
          },
          70,
          6,
        )
        mark(limb, leaf, spot, -0.175, -0.11, 1.99, 0.234, 0.035)
      }
    }
  const stand = part('收藏底座', 0, 0, 0, 0, -1.465, 0)
  lathe(
    stand,
    [
      [0, -0.292],
      [1.59, -0.292],
      [1.66, -0.284],
      [1.686, -0.264],
      [1.687, -0.225],
      [1.633, -0.046],
      [1.623, -0.025],
      [1.599, -0.005],
      [1.41, 0],
      [0, 0],
    ],
    wood,
  )
  ring(stand, -0.021, 1.603, 0.025, nut)
  ring(stand, -0.269, 1.672, 0.012, bronze)
  lathe(
    stand,
    [
      [1.42, 0],
      [1.52, 0.001],
      [1.597, -0.004],
    ],
    lace,
  )
  for (let i = 0; i < 4; i++) {
    const arc = (x, y) => [
      (1.667 - y * 0.27) * sin(x / 1.66 + (pi * i) / 2 + 0.873),
      y - 0.153,
      (1.667 - y * 0.27) * cos(x / 1.66 + (pi * i) / 2 + 0.873),
    ]
    for (let q of [-0.97, 0, 0.97]) mark(stand, leaf, arc, 0, -0.074, q, q ? 0.127 : 0.161, 0.022)
    for (let s of [-1, 1])
      surface(
        stand,
        lace,
        (u, v) =>
          arc(s * (0.127 + u * 0.39), -0.034 + 0.031 * sin(u * TAU - 1.01) + (v - 0.5) * 0.04 * sin(pi * u)),
        28,
        4,
      )
  }
  const tail = part('分節尾巴', 0, 0, 0, 0.52, 0.775, -0.48)
  const tailPath = [
    [
      [0.03, 1, -1.22],
      [0.04, 1.2, -1.451],
      [0.054, 1.55, -1.519],
    ],
    [
      [0.054, 1.55, -1.519],
      [0.117, 1.874, -1.464],
      [0.194, 2.071, -1.305],
    ],
    [
      [0.194, 2.071, -1.305],
      [0.209, 2.283, -1.177],
      [0.219, 2.626, -1.165],
    ],
    [
      [0.219, 2.626, -1.165],
      [0.25, 2.96, -1.3],
      [0.275, 3.142, -1.528],
    ],
    [
      [0.275, 3.142, -1.528],
      [0.33, 3.281, -1.792],
      [0.42, 3.31, -2.092],
    ],
  ]
  tailPath.forEach((a, i) => {
    const radius = 0.188 - i * 0.016
    wire(tail, blue, radius, ...a)
    if (!i) ball(tail, joint, ...a[0], 0.196)
    const end = a[2]
    ball(tail, dark, ...end, radius * 1.06)
    if (i === 2 || i === 4)
      for (const s of [-1, 1]) hub(tail, end[0] + radius * 0.77 * s, end[1], end[2], s, 0.139)
    else {
      const band = mesh(tail, new T.TorusGeometry(radius * 1.06, 0.015, 12, 48), joint, ...end)
      band.quaternion.setFromUnitVectors(
        V(0, 0, 1),
        V(...end)
          .sub(V(...a[1]))
          .normalize(),
      )
    }
  })
  const lanternHolder = part('杏燈', 0.43, 2.449, -2.122, 1.218, 0.132, -0.915)
  const lRoot = group(lanternHolder)
  lRoot.scale.setScalar(0.336)
  const lampArt = lantern(lRoot, true)

  return {
    y: 1.5,
    lift: 0.169,
    z: 0.196,
    frame: [4.83, 8.27, 5.22, 9.1],
    anchors: [
      [0, -0.715, 0],
      null,
      [0, 1.33, 0.65],
      [0, 0.901, 0],
      [0, 0.901, 0],
      [0, 0.921, 0],
      [0, 0.921, 0],
      [0, 0.33, 0],
      [0, 1.05, -1.24],
      [0, 0.725, 0],
    ],
    animate(t, on) {
      lampArt(0, 0, on)
    },
  }
}
