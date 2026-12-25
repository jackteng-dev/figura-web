import { buildFigure, meshKit } from './figureRig.js'
import { catFigure } from './catFigure.js'
import { sealFigure } from './sealFigure.js'
import { camelFigure } from './camelFigure.js'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
const TAU = 2 * Math.PI
export function createStage(canvas, onLost) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  const owned = new Set()
  let dead = false
  function dispose() {
    if (dead) return
    dead = true
    canvas.removeEventListener('webglcontextlost', lost)
    for (const item of owned) item.dispose()
    renderer.dispose()
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss()
  }
  function lost() {
    dispose()
    onLost()
  }
  canvas.addEventListener('webglcontextlost', lost)
  try {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65))
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(30, 1, 0.1, 80),
      root = new T.Group()
    scene.add(root)
    const pmrem = new T.PMREMGenerator(renderer),
      room = new RoomEnvironment()
    const env = pmrem.fromScene(room, 0.035)
    owned.add(env)
    scene.environment = env.texture
    room.dispose()
    pmrem.dispose()
    scene.environmentIntensity = 0.505
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    function light(col, i, x, y, z) {
      const l = new T.DirectionalLight(col, i)
      l.position.set(x, y, z)
      scene.add(l)
      return l
    }
    const keylight = light(0xffefdf, 2.24, -3, 6, 4)
    keylight.castShadow = true
    Object.assign(keylight.shadow.camera, { left: -4, right: 4, bottom: -4, top: 4, near: 0.1, far: 16 })
    keylight.shadow.mapSize.set(1024, 1024)
    keylight.shadow.normalBias = 0.017
    keylight.shadow.bias = -0.00019
    keylight.shadow.radius = 2
    owned.add(keylight.shadow)
    light(0xffb270, 2.6, 2, 2, -4)
    light(0xdad3ff, 1.1, 4, 1, 2)
    light(0xdbe2ff, 1.3, -3, 2, -3)
    const { mesh, group, mat, ring, lathe } = meshKit(owned)
    const gold = mat(0xe7983e, 0.84, 0.25),
      pale = mat(0xffcf70, 0.8, 0.24),
      bronze = mat(0x874327),
      ink = mat(0x201a30, 0.44),
      rust = mat(0x9d231a, 0.12, 0.52),
      silk = mat(0xd04419, 0.2, 0.42)
    function gem(p, y, r, m, s = 1) {
      const o = mesh(p, new T.SphereGeometry(r, 32, 20), m, 0, y)
      o.scale.y = s
      return o
    }
    const teal = mat(0x126575, 0.45),
      red = mat(0xc43221, 0.5)
    function lantern(root, miniature = false) {
      const top = group(root),
        bottom = group(root),
        fringe = group(root),
        core = group(root),
        shells = [group(root), group(root)]
      function collar(p, s) {
        const g = group(p)
        if (s < 0) g.rotation.x = Math.PI
        lathe(
          g,
          [
            [0, 1],
            [0.685, 1],
            [0.697, 1.04],
            [0.655, 1.075],
            [0.604, 1.23],
            [0.545, 1.26],
            [0, 1.26],
          ],
          ink,
        )
        for (let [y, r, t, m] of [
          [1, 0.681, 0.026, bronze],
          [1.038, 0.684, 0.024, pale],
          [1.083, 0.645, 0.018, gold],
          [1.21, 0.606, 0.02, gold],
          [1.245, 0.575, 0.032, pale],
          [1.274, 0.49, 0.015, bronze],
          [1.285, 0.38, 0.012, gold],
        ])
          ring(g, y, r, t, m)
        for (let i = 0; i < 32; i++) {
          let a = (i * TAU) / 32
          const b = mesh(
            g,
            new T.OctahedronGeometry(0.051),
            i % 4 ? pale : gold,
            Math.sin(a) * 0.63,
            1.146,
            0.63 * Math.cos(a),
          )
          b.rotation.y = a
          b.scale.set(i % 4 ? 0.55 : 1.3, 1, 0.5)
        }
        lathe(
          g,
          [
            [0, 1.256],
            [0.34, 1.256],
            [0.31, 1.3],
            [0.2, 1.334],
            [0.135, 1.41],
            [0, 1.41],
          ],
          gold,
        )
        ring(g, 1.33, 0.194, 0.024, ink)
        ring(g, 1.407, 0.133, 0.022, pale)
      }
      collar(top, 1)
      collar(bottom, -1)
      mesh(top, new T.TorusGeometry(0.25, 0.052, 16, 80), gold, 0, 1.652)
      mesh(top, new T.TorusGeometry(0.25, 0.01, 8, 72), pale, 0, 1.652, 0.05)
      mesh(fringe, new T.TorusGeometry(0.105, 0.027, 12, 48), gold, 0, -1.49)
      gem(fringe, -1.646, 0.113, rust)
      ring(fringe, -1.644, 0.108, 0.014, gold)
      for (let i = 0; i < 56; i++) {
        const a = (i * TAU) / 56,
          r = 0.149 + 0.015 * Math.sin(7 * a)
        const cord = new T.CatmullRomCurve3(
          [
            [0.055, -1.7],
            [0.09, -1.87],
            [r, -2.17],
            [r * 1.13, -2.36 + 0.019 * Math.cos(7 * a)],
          ].map(([x, y]) => new T.Vector3(x * Math.cos(a), y, x * Math.sin(a))),
        )
        mesh(fringe, new T.TubeGeometry(cord, 9, 0.0125, 6), i % 7 === 0 ? silk : rust)
      }
      lathe(
        fringe,
        [
          [0, -2.35],
          [0.16, -2.35],
          [0.06, -1.73],
          [0, -1.7],
        ],
        rust,
      )
      for (let i = 0; i < 4; i++) ring(fringe, -1.73 - i * 0.022, 0.081, 0.015, i % 2 ? gold : pale)
      const bulb = mat(0xffb13c, 0.3, 0.38)
      gem(core, 0.01, 0.317, bulb, 1.39)
      for (let s of [-1, 1]) {
        const g = group(core)
        if (s < 0) g.rotation.x = Math.PI
        lathe(
          g,
          [
            [0, 0.375],
            [0.14, 0.375],
            [0.17, 0.416],
            [0.17, 0.46],
            [0.075, 0.51],
            [0.075, 0.68],
            [0, 0.68],
          ],
          bronze,
        )
        for (let y of [0.41, 0.46, 0.525, 0.635, 0.675]) ring(g, y, y < 0.5 ? 0.168 : 0.088, 0.019, pale)
      }
      for (let i = 0; i < 6; i++) {
        let wire = mesh(core, new T.TorusGeometry(0.376, 0.012, 8, 64), gold)
        wire.scale.y = 1.34
        wire.rotation.y = (i * Math.PI) / 6
      }
      const lit = { value: 1 }
      const paper = new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: { lit },
        vertexShader: `
 varying vec3 p;
 void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `
 varying vec3 p;uniform float lit;
 float leaf(vec2 a,float angle,vec2 center,float size){
  float c=cos(angle),s=sin(angle);vec2 q=mat2(c,-s,s,c)*(a-center)/size;
  return abs(q.x)+.088*pow(abs(q.y/.32),2.)-.088;
 }
 void main(){
  float angle=atan(p.x,p.z);
  float y=p.y;
  float x=(fract((angle-.261799)*6./6.2831853+.5)-.5)*1.4;
  float d=min(leaf(vec2(x,y),0.,vec2(0.,.148),1.1),leaf(vec2(abs(x),y),.52,vec2(.252,-.179),.96));
  float a=fract(angle*12./6.2831853);
  float ribs=smoothstep(.45,.5,abs(a-.5));
  float weft=fract((y+.022)*8.5);
  float grain=fract(sin(dot(floor(vec2(angle*430.,y*300.)),vec2(64.1,97.3)))*3741.43);
  float middle=1.-pow(abs(y),1.8);
  float v=.5+.5*cos(12.*angle+3.14159);
  vec3 col=mix(vec3(.42,.078,.048),vec3(1.,.43,.051),lit)+middle*vec3(.145,.149,.035)*lit;
  col*=.88+.12*v+.05*grain-.23*ribs-.14*smoothstep(.395,.49,abs(weft-.5))+.07*smoothstep(.16,.46,weft)*(1.-step(.5,weft));
  col*=1.-.26*pow(abs(y),6.);
  if(!gl_FrontFacing)col*=.68;
  float edge=smoothstep(.0,.027,d);
  col=mix(vec3(.46,.104,.023),col,edge);
  col=mix(col,mix(vec3(.98,.57,.12),vec3(1.,.946,.538),lit),1.-smoothstep(-.009,0.,d));
  gl_FragColor=vec4(col,1.);
 }`,
      })
      for (let i = 0; i < 2; i++) {
        const profile = []
        for (let j = 0; j <= 112; j++) {
          const y = j / 56 - 1
          profile.push(new T.Vector2(1.322 * Math.sqrt(1 - 0.767 * y * y), y))
        }
        const start = i * Math.PI
        mesh(shells[i], new T.LatheGeometry(profile, 96, start, Math.PI), paper)
        for (let y of [-0.999, 0.999])
          mesh(shells[i], new T.TorusGeometry(0.64, 0.025, 10, 64, Math.PI), gold, 0, y)
            .rotateX(Math.PI / 2)
            .rotateZ(i * Math.PI - Math.PI / 2)
        for (let k = 0; k <= 6; k++) {
          const a = start + (k * Math.PI) / 6,
            curve = new T.CatmullRomCurve3(
              profile
                .filter((_, j) => j % 4 === 0)
                .map(({ x, y }) => new T.Vector3(x * Math.sin(a), y, x * Math.cos(a))),
            )
          mesh(shells[i], new T.TubeGeometry(curve, 40, k % 6 ? 0.008 : 0.019, 7), k % 6 ? bronze : gold)
        }
      }
      const lamp = new T.PointLight(0xff7626, 6, 6)
      root.add(lamp)
      const tex = document.createElement('canvas')
      tex.width = tex.height = 256
      const ct = tex.getContext('2d'),
        grad = ct.createRadialGradient(128, 128, 0, 128, 128, 128)
      for (const [f, c] of [
        [0, '#fff3d4'],
        [0.22, '#ffbf50aa'],
        [0.57, '#ff8c2055'],
        [1, '#ff530000'],
      ])
        grad.addColorStop(f, c)
      ct.fillStyle = grad
      ct.fillRect(0, 0, 256, 256)
      const glow = new T.Sprite(
        new T.SpriteMaterial({
          map: new T.CanvasTexture(tex),
          blending: T.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      )
      root.add(glow)
      owned.add(glow.material)
      owned.add(glow.material.map)

      return (t, angle, on) => {
        const turn = angle - 0.262 * (1 - t)
        root.rotation.set(0.108, turn, 0)
        root.position.y = 0.17 + t * 0.09
        top.position.y = 0.62 * t
        bottom.position.y = -0.46 * t
        fringe.position.y = -0.9 * t
        for (let i = 0; i < 2; i++) {
          const dir = i ? -1 : 1
          shells[i].rotation.y = dir * t * 0.24
          shells[i].position.set(dir * 1.01 * t, 0, 0)
        }
        bulb.color.setHex(on ? 0xffb13c : 0x382434)
        bulb.emissive.setHex(on ? 0xffbd42 : 0x220800)
        bulb.emissiveIntensity = on ? 2 : 0.1
        lamp.intensity = on ? (miniature ? 0.24 : 4) : 0
        lit.value = on ? 1 : 0
        glow.scale.setScalar(4.48 - t * 2.28)
        glow.material.opacity = on ? 0.94 : 0
      }
    }
    function compass(root) {
      const base = group(root),
        dial = group(root),
        needle = group(root),
        rim = group(root)
      const disk = (p, r, h, z, m) =>
        mesh(p, new T.CylinderGeometry(r, r, h, 96), m, 0, 0, z).rotateX(Math.PI / 2)
      const hoop = (p, r, t, z, m) => mesh(p, new T.TorusGeometry(r, t, 16, 100), m, 0, 0, z)
      disk(base, 1.54, 0.27, -0.17, bronze)
      hoop(base, 1.49, 0.083, -0.25, pale)
      hoop(base, 1.55, 0.05, -0.1, gold)
      mesh(base, new T.TorusGeometry(0.254, 0.065, 12, 48), gold, 0, 1.84, -0.14)
      mesh(base, new T.CylinderGeometry(0.14, 0.21, 0.2, 24), pale, 0, 1.55, -0.14)
      const face = document.createElement('canvas')
      face.width = face.height = 768
      const c = face.getContext('2d')
      c.translate(384, 384)
      c.fillStyle = '#0e3749'
      c.fillRect(-384, -384, 768, 768)
      for (let r of [135, 148, 255, 310, 355]) {
        c.strokeStyle = '#f5cf82'
        c.lineWidth = 2
        c.beginPath()
        c.arc(0, 0, r, 0, TAU)
        c.stroke()
      }
      for (let i = 0; i < 120; i++) {
        c.fillStyle = i % 5 ? '#d5f3e6' : '#ffc86a'
        c.fillRect(-1.8, -353, 3.6, i % 5 ? 15 : 36)
        c.rotate(TAU / 120)
      }
      for (let i = 0; i < 16; i++) {
        const r = i % 2 ? 134 : i % 4 ? 204 : 248
        for (let s of [-1, 1]) {
          c.beginPath()
          c.moveTo(0, 0)
          c.lineTo(0, -r)
          c.lineTo(s * 34, -48)
          c.fillStyle = s === 1 ? '#f8dda0' : '#b17438'
          c.fill()
        }
        if (i % 4 === 0) {
          c.fillStyle = i ? '#ffe4a5' : '#ff6746'
          c.font = 'bold 48px Georgia'
          c.textAlign = 'center'
          c.fillText('NESW'[i / 4], 0, -263)
        }
        c.rotate(TAU / 16)
      }
      const map = new T.CanvasTexture(face)
      map.colorSpace = T.SRGBColorSpace
      owned.add(map)
      disk(dial, 1.48, 0.057, 0.008, teal)
      mesh(dial, new T.CircleGeometry(1.455, 96), new T.MeshBasicMaterial({ map }), 0, 0, 0.04)
      for (const s of [1, -1])
        mesh(needle, new T.ConeGeometry(0.167, 1.11, 4), s === 1 ? red : pale, 0, 0.545 * s, 0.135).rotateZ(
          s === 1 ? 0 : Math.PI,
        ).scale.z = 0.42
      disk(needle, 0.15, 0.16, 0.17, gold)
      disk(needle, 0.095, 0.05, 0.26, ink)
      hoop(rim, 1.49, 0.107, 0.122, gold)
      hoop(rim, 1.37, 0.025, 0.172, pale)
      hoop(rim, 1.58, 0.025, 0.177, teal)
      for (let i = 0; i < 12; i++) {
        const a = (TAU * i) / 12
        mesh(
          rim,
          new T.OctahedronGeometry(0.067),
          teal,
          1.49 * Math.cos(a),
          1.49 * Math.sin(a),
          0.234,
        ).rotation.z = a
      }
      return (t, angle, on, fx) => {
        root.rotation.set(0.135, -0.18 - 0.78 * t + angle, 0)
        root.position.y = -0.2
        base.position.z = -1.67 * t
        dial.position.z = -0.61 * t
        needle.position.z = 0.57 * t
        rim.position.z = 1.63 * t
        needle.rotation.z = -0.6 + fx * (TAU + 0.9)
      }
    }
    function glass(root) {
      const sand = mat(0xffb947, 0.06, 0.67),
        crystal = mat(0x83e8f8, 0.15, 0.21)
      crystal.transparent = true
      crystal.opacity = 0.26
      crystal.depthWrite = false
      const sides = [],
        posts = [],
        sandBody = group(root)
      for (const s of [1, -1]) {
        const cap = group(root),
          half = group(root)
        if (s < 0) {
          cap.rotation.x = Math.PI
          half.rotation.x = Math.PI
        }
        lathe(
          cap,
          [
            [0, 1.42],
            [1.05, 1.42],
            [1.14, 1.5],
            [1.14, 1.64],
            [1, 1.75],
            [0, 1.75],
          ],
          teal,
        )
        for (const [y, r] of [
          [1.43, 1.055],
          [1.5, 1.14],
          [1.65, 1.14],
          [1.73, 1.03],
          [1.746, 0.73],
        ])
          ring(cap, y, r, 0.036, gold)
        for (let i = 0; i < 24; i++) {
          let a = (i * TAU) / 24
          mesh(
            cap,
            new T.OctahedronGeometry(0.063),
            pale,
            1.15 * Math.cos(a),
            1.571,
            1.15 * Math.sin(a),
          ).rotation.y = a
        }
        lathe(
          half,
          [
            [0.073, 0],
            [0.124, 0.16],
            [0.49, 0.54],
            [0.62, 0.7],
            [0.7, 0.89],
            [0.72, 1.05],
            [0.67, 1.22],
            [0.54, 1.41],
            [0, 1.425],
          ],
          crystal,
        )
        const vessel = group(sandBody)
        if (s < 0) vessel.rotation.x = Math.PI
        s > 0
          ? lathe(
              vessel,
              [
                [0, 0.055],
                [0.047, 0.058],
                [0.095, 0.17],
                [0.46, 0.55],
                [0.555, 0.67],
                [0, 0.65],
              ],
              sand,
            )
          : lathe(
              vessel,
              [
                [0, 0.84],
                [0.66, 1.064],
                [0.63, 1.22],
                [0.509, 1.4],
                [0, 1.4],
              ],
              sand,
            )
        sides.push({ s, cap, half, vessel })
      }
      ring(root, 0, 0.09, 0.036, pale)
      for (let i = 0; i < 4; i++) {
        const post = group(root),
          a = (i * TAU) / 4 + 0.7
        lathe(
          post,
          [
            [0, -1.43],
            [0.125, -1.43],
            [0.125, -1.25],
            [0.065, -1.16],
            [0.054, 1.16],
            [0.125, 1.25],
            [0.125, 1.43],
            [0, 1.43],
          ],
          gold,
        )
        for (let y of [-1.28, -0.08, 0.08, 1.28]) ring(post, y, 0.105, 0.024, pale)
        gem(post, 0, 0.122, teal, 1.3)
        posts.push({ post, a })
      }
      const stream = mesh(sandBody, new T.CylinderGeometry(0.016, 0.012, 0.96), sand, 0, -0.44)
      return (t, angle, on, fx) => {
        root.rotation.set(0.12, angle, Math.PI * fx)
        sandBody.rotation.x = fx > 0.5 ? Math.PI : 0
        for (const { cap, half, s, vessel } of sides) {
          cap.position.y = s * t * 0.93
          vessel.position.y = half.position.y = s * t * 0.27
        }
        stream.visible = t < 0.05
        for (const { post, a } of posts)
          post.position.set(Math.cos(a) * (0.971 + t * 1.04), 0, Math.sin(a) * (0.971 + t * 1.04))
      }
    }
    const size = new T.Vector2()
    const accessories = { lamp: lantern, compass, glass }
    const figures = { lamp: catFigure, compass: sealFigure, glass: camelFigure }
    const kit = {
      owned,
      mesh,
      group,
      mat,
      ring,
      lathe,
      gold,
      bronze,
      pale,
      teal,
      silk,
      lantern,
      compass,
      glass,
    }
    const cache = new Map()
    function draw(kind, t, angle, on, fx, detail, pitch, zoom) {
      if (dead) return
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      const id = detail ? 'detail-' + kind : kind
      if (!cache.has(id)) {
        const node = group(root)
        const render = detail ? accessories[kind](node) : buildFigure(node, figures[kind], kit)
        cache.set(id, { node, render })
      }
      for (const [key, obj] of cache) obj.node.visible = key === id
      const frame = cache.get(id).render(t, angle, on, fx, pitch) || [5.02, 7.04, 4.42, 7.72]
      const span =
        Math.max(T.MathUtils.lerp(frame[0], frame[1], t), (T.MathUtils.lerp(frame[2], frame[3], t) * h) / w) /
        zoom
      if (size.x !== w || size.y !== h) {
        renderer.setSize(w, h, false)
        size.set(w, h)
      }
      camera.fov = detail ? 30 : 21
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      camera.position.set(0, 0, span / (2 * Math.tan((Math.PI * camera.fov) / 360)))
      renderer.render(scene, camera)
      return span
    }
    return { draw, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
export function sky(canvas, kind) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    c = canvas.getContext('2d')
  canvas.width = w * 1.5
  canvas.height = h * 1.5
  c.scale(1.5, 1.5)
  let seed = 43
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const x0 = w * (w > 760 ? 0.704 : 0.5),
    y0 = h * (w > 760 ? 0.43 : 0.5),
    R = Math.min(w * 0.4, h * 0.36)
  for (let i = 0; i < w * 0.32; i++) {
    let x = rand() * w,
      y = rand() * h * 0.85,
      r = rand() ** 6 * 1.8 + 0.3
    c.fillStyle = 'rgba(255,212,143,' + (0.22 + 0.7 * rand()) + ')'
    c.beginPath()
    c.arc(x, y, r, 0, TAU)
    c.fill()
    if (r > 1.95) {
      c.fillRect(x - 6, y - 0.4, 12, 0.8)
      c.fillRect(x - 0.4, y - 7, 0.8, 14)
    }
  }
  c.strokeStyle = '#ffcd772a'
  c.lineWidth = 0.8
  for (let r of [R, R * 1.035]) {
    c.beginPath()
    c.arc(x0, y0, r, 0, TAU)
    c.stroke()
  }
  for (let i = 0; i < 72; i++) {
    const a = (i * TAU) / 72
    c.save()
    c.translate(x0 + R * Math.cos(a), y0 + R * Math.sin(a))
    c.rotate(a + Math.PI / 2)
    c.fillStyle = '#efbb6966'
    if (i % 9 == 0) {
      c.rotate(Math.PI / 4)
      c.fillRect(-3, -3, 6, 6)
    } else c.fillRect(0, 0, 0.8, i % 3 === 0 ? 9 : 4)
    c.restore()
  }
  for (let layer = 0; layer < 4; layer++) {
    c.fillStyle = (
      kind === 'compass'
        ? ['#1d647e66', '#16546b99', '#0a3d56', '#082c42']
        : kind === 'glass'
          ? ['#cf663755', '#883f2c88', '#57283b', '#301d38']
          : ['#2f284d73', '#252341ab', '#191d37', '#10152c']
    )[layer]
    c.beginPath()
    c.moveTo(-4, h)
    let noise = 0
    for (let x = -4; x < w + 15; x += 6) {
      noise = noise * 0.94 + rand() * 7 - 3.5
      const y =
        h * (0.81 + 0.046 * layer) -
        Math.pow(Math.abs((2 * x) / w - 1), 2) * h * 0.16 +
        noise +
        Math.sin(x / 93 + layer * 3) * 18
      c.lineTo(x, y)
      if (rand() < 0.25 && layer >= 2) {
        let r = 8 + rand() * 32
        c.lineTo(x + 4, y - r)
        c.lineTo(x + 8, y + 6)
      }
    }
    c.lineTo(w + 15, h)
    c.fill()
  }
  for (let i = 0; i < 34; i++) {
    const x = rand() * w,
      y = h * (0.52 + 0.38 * rand()),
      r = 1 + rand() ** 4 * 6
    if (x < w * 0.86 && x > w * 0.09 && y < h * 0.7) continue
    const g = c.createRadialGradient(x, y, 0, x, y, r * 5)
    g.addColorStop(0, '#ff923358')
    g.addColorStop(1, '#ff773300')
    c.fillStyle = g
    c.fillRect(x - r * 5, y - r * 5, r * 10, r * 10)
    c.fillStyle = '#ffc575aa'
    c.beginPath()
    c.ellipse(x, y, r * 0.8, r, 0, 0, TAU)
    c.fill()
  }
}
