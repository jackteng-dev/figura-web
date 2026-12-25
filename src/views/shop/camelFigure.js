import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
export function camelFigure({
  group,
  mesh,
  mat,
  gold,
  bronze,
  pale,
  teal,
  lathe,
  ring,
  ball,
  part,
  spread,
  surface,
  mark,
  pin,
  ovalBand,
  tuft,
  wire,
  mount,
  glass,
}) {
  const { sin, cos, PI } = Math,
    tau = 2 * PI
  const fleece = mat(0xe99b54, 0.05, 0.66),
    hair = mat(0xc37535, 0.05, 0.59),
    cream = mat(0xffcf95, 0.04, 0.63),
    hide = mat(0x763519, 0.05, 0.64),
    coffee = mat(0x462219, 0.09, 0.58),
    eye = mat(0x251212, 0.14, 0.2),
    white = mat(0xfff3db, 0.08, 0.28),
    blush = mat(0xd26042, 0.05, 0.61),
    aqua = mat(0x078986, 0.28, 0.34),
    sand = mat(0xc18248, 0.13, 0.76)
  const stand = part('Sandstone', 0, 0, 0, 0, -1.49, 0)
  lathe(
    stand,
    [
      [0, -0.542],
      [1.468, -0.542],
      [1.487, -0.475],
      [1.436, -0.412],
      [1.338, -0.079],
      [1.356, -0.031],
      [1.334, 0],
      [0, 0],
    ],
    sand,
  )
  for (const [y, r] of [
    [-0.47, 1.451],
    [-0.398, 1.412],
    [-0.1, 1.34],
    [-0.013, 1.321],
  ])
    ring(stand, y, r, 0.029, gold)
  for (let i = 0; i < 18; i++) {
    const g = mount(stand, 1.402 * sin((i * tau) / 18), -0.26, 1.402 * cos((i * tau) / 18))
    g.rotation.y = (i * tau) / 18
    g.rotation.x = -0.27
    ball(g, teal, 0, -0.044, -0.019, 0.172, 0.123, 0.048)
    wire(
      g,
      gold,
      0.022,
      [-0.165, -0.109, 0.026],
      [-0.128, 0.017, 0.021],
      [0, 0.113, 0.022],
      [0.128, 0.017, 0.021],
      [0.165, -0.109, 0.026],
    )
    pin(g, pale, 0.216, 0, -0.002, 0.059)
  }
  const torso = part('Torso', 0, 0, 0, 0, 0.208, 0)
  ball(torso, fleece, 0, 1.115, -0.054, 0.616, 0.576, 1.022)
  ball(torso, fleece, 0, 1.24, 0.522, 0.465, 0.51, 0.544)
  const neck = part('Neck', 0, 0, 0, 0, 0, 0)
  spread(neck, -1.014, 0.743)
  ball(neck, fleece, 0, 1.718, 0.807, 0.38, 0.738, 0.395).rotation.x = 0.298
  for (let i = -1; i <= 1; i++) {
    tuft(
      neck,
      hair,
      [
        [i * 0.177, 2.15, 1.098],
        [i * 0.229, 1.96, 1.216],
        [i * 0.219, 1.788, 1.17],
      ],
      0.149,
    )
    tuft(
      neck,
      fleece,
      [
        [i * 0.121, 1.965, 1.13],
        [i * 0.145, 1.781, 1.223],
        [i * 0.126, 1.546 + 0.085 * Math.abs(i), 1.178],
      ],
      0.128,
    )
  }
  const collar = mount(neck, 0, 1.54, 0.756)
  collar.rotation.x = 0.321
  ovalBand(collar, teal, 0, 0, 0, 0.422, 0.495, 0.097)
  ovalBand(collar, gold, 0, 0.055, 0, 0.453, 0.526, 0.032)
  for (let i = -4; i <= 4; i++) {
    const g = mount(collar, 0.486 * sin(i * 0.547), -0.071, 0.569 * cos(i * 0.547))
    g.rotation.y = i * 0.547
    ball(g, cream, 0, 0, 0, 0.142, 0.124, 0.038)
    ball(g, teal, 0, 0.015, 0.033, 0.118, 0.097, 0.026)
    pin(g, pale, 0, 0, 0.06, 0.046)
    if (i % 2 === 0) {
      ball(g, gold, 0, -0.118, 0, 0.043)
      pin(g, gold, 0, -0.223, 0, 0.084).scale.y = 1.39
    }
  }
  const head = part('Head', 0, 2.383, 1.045, 0, 0, 0)
  spread(head, -1.06, 1.619)
  head.rotation.y = 0.234
  ball(head, fleece, 0, 0, 0, 0.568, 0.573, 0.558)
  ball(head, cream, 0, -0.125, 0.484, 0.351, 0.294, 0.31)
  ball(head, fleece, 0, -0.252, 0.367, 0.376, 0.237, 0.31)
  ovalBand(head, aqua, 0, -0.144, 0.017, 0.553, 0.567, 0.047, -0.084)
  function tassel(p, x, y, z) {
    const g = mount(p, x, y, z)
    ball(g, gold, 0, 0, 0, 0.052)
    lathe(
      g,
      [
        [0, -0.27],
        [0.108, -0.254],
        [0.096, -0.139],
        [0.048, -0.045],
        [0, -0.045],
      ],
      teal,
    )
    for (let i = 0; i < 11; i++) {
      const a = (tau * i) / 11
      wire(
        g,
        aqua,
        0.009,
        [0.048 * sin(a), -0.052, 0.048 * cos(a)],
        [0.082 * sin(a), -0.122, 0.082 * cos(a)],
        [0.104 * sin(a), -0.261, 0.104 * cos(a)],
      )
    }
    ring(g, -0.06, 0.054, 0.015, gold)
  }
  for (const s of [-1, 1]) {
    const ear = mount(head, 0.402 * s, 0.352, -0.113)
    ear.rotation.z = -0.66 * s
    surface(ear, fleece, (u, v) => {
      let a = u * tau,
        r = 0.153 * (1 - v) ** 0.55
      return [sin(a) * r * 1.21, v * 0.492, cos(a) * r + 0.132 * v * v]
    })
    surface(ear, blush, (u, v) => {
      let w = (u - 0.5) * 1.64,
        t = 0.18 + 0.761 * v,
        r = 0.153 * (1 - t) ** 0.55
      return [w * r * 1.21, t * 0.492, 0.007 + r * Math.sqrt(1 - w * w) + 0.132 * t * t]
    })
    const iris = mount(head, s * 0.355, 0.039, 0.39)
    iris.rotation.y = s * 0.655
    ball(iris, white, 0, 0, 0.01, 0.142, 0.16, 0.071)
    ball(iris, coffee, -s * 0.014, 0.005, 0.037, 0.124, 0.151, 0.078)
    ball(iris, eye, -s * 0.02, 0.029, 0.081, 0.102, 0.116, 0.059)
    ball(iris, white, -0.041, 0.092, 0.126, 0.037, 0.039, 0.018)
    wire(
      iris,
      coffee,
      0.018,
      ...Array.from({ length: 12 }, (_, k) => [
        s * (k * 0.029 - 0.136),
        0.108 + 0.051 * sin((k * PI) / 9),
        0.029,
      ]),
    )
    wire(
      iris,
      hide,
      0.019,
      ...Array.from({ length: 8 }, (_, k) => [
        s * (k * 0.019 - 0.071),
        0.229 + 0.018 * sin((k * PI) / 7),
        -0.041,
      ]),
    )
    for (let j = 0; j < 3; j++)
      ball(iris, blush, s * (0.023 + 0.046 * j), -0.179 + 0.013 * j, -0.003, 0.012, 0.032, 0.014).rotation.z =
        0.3 * s
    ball(head, cream, s * 0.132, -0.112, 0.601, 0.203, 0.183, 0.18)
    ball(head, hide, s * 0.076, -0.038, 0.767, 0.039, 0.014, 0.011).rotation.z = 0.417 * s
    wire(
      head,
      coffee,
      0.009,
      [0, -0.147, 0.748],
      [0.12 * s, -0.242, 0.728],
      [0.224 * s, -0.231, 0.692],
      [0.264 * s, -0.177, 0.719],
    )
    wire(
      head,
      aqua,
      0.045,
      [0, 0.151, 0.594],
      [s * 0.207, 0.105, 0.548],
      [s * 0.301, 0.003, 0.483],
      [s * 0.369, -0.144, 0.416],
    )
    const hook = mount(head, s * 0.381, -0.15, 0.421)
    hook.rotation.y = s * 0.679
    ball(hook, gold, 0, 0, 0, 0.097, 0.11, 0.065)
    ball(hook, pale, 0, 0, 0.046, 0.072, 0.084, 0.041)
    tassel(hook, 0, -0.158, 0.047)
    for (let i = 0; i < 3; i++)
      tuft(
        head,
        hair,
        [
          [0.385 * s, 0.243 - i * 0.123, -0.254],
          [0.499 * s, 0.144 - i * 0.125, -0.219],
          [0.505 * s, 0.002 - i * 0.107, -0.259],
        ],
        0.119,
      )
  }
  for (let i = -2; i <= 2; i++)
    tuft(
      head,
      i % 2 ? hair : fleece,
      [
        [i * 0.067, 0.482, 0.046],
        [i * 0.112, 0.547, 0.198],
        [i * 0.134 - 0.075, 0.407 - 0.026 * i, 0.365],
      ],
      0.136,
    )
  const load = part('Saddle', 0, 0, 0, 0, 0, 0)
  spread(load, 0.73, 1.176)
  const box = (p, m, x, y, z, w, h, d, r) => mesh(p, new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z)
  box(load, teal, 0, 1.479, -0.277, 1.166, 0.413, 1.308, 0.19)
  const roll = part('Travel roll', 0, 2.083, -0.311, 0, 0, 0)
  spread(roll, 1.048, 1.502)
  mesh(roll, new T.CylinderGeometry(0.322, 0.322, 1.207, 48), cream).rotateZ(PI / 2)
  for (let s of [-1, 1]) {
    wire(
      roll,
      sand,
      0.037,
      ...Array.from({ length: 45 }, (_, k) => [
        0.61 * s,
        (0.034 + k * 0.0057) * sin(k * 0.305),
        (0.034 + k * 0.0057) * cos(k * 0.305),
      ]),
    )
    mesh(roll, new T.CylinderGeometry(0.331, 0.331, 0.094, 48), hide, s * 0.288).rotateZ(PI / 2)
    box(roll, gold, 0.288 * s, 0.072, 0.321, 0.113, 0.126, 0.037, 0.019)
    box(roll, hide, 0.288 * s, 0.072, 0.344, 0.064, 0.086, 0.012, 0.005)
    const flap = mount(load, s * 0.542, 1.416, -0.24)
    flap.rotation.y = (s * PI) / 2
    box(flap, cream, 0, -0.018, 0, 1.23, 0.839, 0.134, 0.057)
    box(flap, gold, 0, 0.055, 0.071, 1.172, 0.824, 0.078, 0.035)
    box(flap, teal, 0, 0.059, 0.111, 1.099, 0.729, 0.024, 0.012)
    for (let i = -3; i <= 3; i++) {
      pin(flap, i % 2 === 0 ? gold : pale, 0.15 * i, -0.323 - 0.07 * cos(i), 0.038, 0.137)
      pin(flap, gold, i * 0.157, -0.173, 0.124, 0.054)
    }
    for (let i of [-1, 1]) {
      box(flap, hide, i * 0.439, 0.03, 0.134, 0.095, 0.783, 0.063, 0.027)
      box(flap, gold, i * 0.439, 0.207, 0.182, 0.139, 0.127, 0.035, 0.017)
      tassel(flap, i * 0.439, -0.401, 0.161)
    }
    box(flap, hide, 0, 0.045, 0.152, 0.697, 0.862, 0.118, 0.057)
    box(flap, gold, 0, 0.043, 0.217, 0.601, 0.764, 0.061, 0.028)
    box(flap, coffee, 0, 0.042, 0.25, 0.551, 0.708, 0.022, 0.01)
    pin(flap, gold, 0, 0.405, 0.267, 0.123)
    pin(flap, aqua, 0, 0.405, 0.309, 0.065)
    pin(flap, gold, 0, -0.349, 0.267, 0.108)
    if (s < 0) {
      pin(flap, pale, 0, 0.05, 0.264, 0.211)
      pin(flap, teal, 0, 0.05, 0.335, 0.119)
    }
  }
  const clock = part('Hourglass', 0.858, 1.467, -0.24, 0, 0, 0)
  spread(clock, 2.118, 0.315, 0.47)
  clock.rotation.y = PI / 2
  const hour = group(clock)
  hour.scale.setScalar(0.191)
  const update = glass(hour)
  const tail = part('Tail', 0, 0, 0, 0, 0, 0)
  spread(tail, 0.622, 0.109)
  wire(tail, hair, 0.054, [0, 1.185, -0.886], [0, 1.024, -1.17], [0.085, 1.087, -1.365])
  tuft(
    tail,
    hair,
    [
      [0.065, 1, -1.291],
      [0.093, 1.096, -1.454],
      [0.041, 1.321, -1.502],
    ],
    0.122,
  )
  for (let rear of [false, true])
    for (let s of [-1, 1]) {
      const x = s * 0.338,
        z = rear ? -0.668 : 0.563
      const limb = part((rear ? 'Hind' : 'Fore') + (s > 0 ? '_L' : '_R'), x, 0, z, 0, 0, 0)
      const sx = (rear ? 1 : -1) * (s > 0 ? (rear ? 2.453 : 1.168) : rear ? 1.268 : 2.463),
        sz = s > 0 ? 0.484 : -0.519
      spread(
        limb,
        sx - (0.652 * x - 0.758 * z),
        Math.abs(sx) > 2 ? -0.218 : -0.633,
        sz - (0.758 * x + 0.652 * z),
      )
      lathe(
        limb,
        [
          [0, 0.119],
          [0.193, 0.119],
          [0.178, 0.364],
          [0.201, 0.567],
          [0.186, 0.69],
          [0.213, 0.769],
          [0.254, 0.926],
          [0.198, 1.114],
          [0, 1.163],
        ],
        fleece,
      )
      for (let i of [-1, 1]) ball(limb, coffee, i * 0.068, 0.116, 0.043, 0.147, 0.132, 0.217)
      ball(limb, fleece, 0, 0.729, 0, 0.205, 0.291, 0.237)
    }
  return {
    y: 1.303,
    lift: 0.132,
    z: 0.052,
    frame: [4.68, 8.14, 5.16, 9.05],
    anchors: [
      [0, 0.221, 0],
      null,
      [0, 1.73, 0.85],
      [0, 0, 0],
      [0, 1.517, -0.31],
      [0, 0, 0],
      [0, 0, 0],
      [0, 1.12, -1.29],
      ...Array(4).fill([0, 0.871, 0]),
    ],
    animate(t, on, fx) {
      update(0, 0, on, fx)
      clock.rotation.y = PI / 2 - 0.563 * t
      hour.scale.setScalar(0.191 + 0.141 * t)
    },
  }
}
