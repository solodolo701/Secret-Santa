import * as THREE from "three";

// A glowing particle Christmas tree: no post-processing, just additive points,
// so it stays smooth on phones.

function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

const POINT_VERT = `
  uniform float uTime; uniform float uScale;
  attribute float aSize; attribute float aPhase; attribute vec3 color;
  varying vec3 vColor; varying float vAlpha;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vAlpha = 0.55 + 0.45 * sin(uTime * (1.5 + fract(aPhase) * 3.0) + aPhase * 6.28);
    vColor = color;
    gl_PointSize = min(aSize * uScale / -mv.z, 40.0);
  }`;

const POINT_FRAG = `
  varying vec3 vColor; varying float vAlpha;
  void main(){
    float d = length(gl_PointCoord - 0.5);
    float core = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor, core * core * vAlpha);
  }`;

export function createScene(canvas, { reduceMotion = false } = {}) {
  const rand = rng(2512);
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
  let pr = Math.min(window.devicePixelRatio, small ? 1.5 : 1.75);
  renderer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 200);

  const uniforms = { uTime: { value: 0 }, uScale: { value: 1 } };
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

  function makePoints(list) {
    const n = list.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), phase = new Float32Array(n);
    list.forEach((p, i) => {
      pos.set(p.pos, i * 3);
      col.set(p.color, i * 3);
      size[i] = p.size;
      phase[i] = rand() * 10;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    return new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, ...additive }));
  }

  const tree = new THREE.Group();
  scene.add(tree);
  const H = 6.4, R = 2.5;

  // Needles: a cone of frosty sparkles, denser near the surface.
  {
    const list = [];
    const N = small ? 4200 : 7000;
    for (let i = 0; i < N; i++) {
      const h = Math.pow(rand(), 0.85);
      const rMax = R * (1 - h) + 0.05;
      const r = rMax * (0.55 + 0.45 * Math.sqrt(rand()));
      const a = rand() * Math.PI * 2;
      const tint = rand();
      const color = tint < 0.06 ? [1.0, 0.8, 0.45] : tint < 0.1 ? [0.75, 0.85, 1.0] : [0.62, 0.7, 0.85];
      list.push({ pos: [Math.cos(a) * r, h * H, Math.sin(a) * r], color, size: 0.05 + rand() * 0.09 });
    }
    tree.add(makePoints(list));
  }

  // Ornaments: a few warm, larger lights.
  {
    const list = [];
    const palette = [[1, 0.25, 0.2], [1, 0.75, 0.3], [1, 0.85, 0.5], [0.95, 0.35, 0.3]];
    for (let i = 0; i < 46; i++) {
      const h = 0.06 + rand() * 0.82;
      const r = R * (1 - h) * 0.98;
      const a = i * 2.39996;
      list.push({ pos: [Math.cos(a) * r, h * H, Math.sin(a) * r], color: palette[i % 4], size: 0.28 + rand() * 0.14 });
    }
    tree.add(makePoints(list));
  }

  // Spiral ribbon of light with a bright pulse travelling up it.
  {
    const N = small ? 1700 : 2800;
    const turns = 5.2;
    const pos = new Float32Array(N * 3), t = new Float32Array(N), size = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = i / N;
      const a = u * turns * Math.PI * 2;
      const r = R * 1.32 * (1 - u) + 0.15 + (rand() - 0.5) * 0.04;
      pos.set([Math.cos(a) * r, u * H * 0.96 + (rand() - 0.5) * 0.03, Math.sin(a) * r], i * 3);
      t[i] = u;
      size[i] = 0.09 + rand() * 0.06;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aT", new THREE.BufferAttribute(t, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    tree.add(new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms,
      ...additive,
      vertexShader: `
        uniform float uTime; uniform float uScale;
        attribute float aT; attribute float aSize;
        varying float vA;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float trail = exp(-abs(aT - fract(uTime * 0.07)) * 18.0);
          vA = 0.35 + trail * 1.4;
          gl_PointSize = min(aSize * (1.0 + trail * 1.8) * uScale / -mv.z, 36.0);
        }`,
      fragmentShader: `
        varying float vA;
        void main(){
          float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
          gl_FragColor = vec4(vec3(0.9, 0.95, 1.0), a * a * vA);
        }`,
    })));
  }

  // Star on top: a canvas-drawn flare.
  function flareTexture() {
    const s = 256, c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d");
    const m = s / 2;
    const glow = g.createRadialGradient(m, m, 0, m, m, m);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(0.08, "rgba(220,235,255,.9)");
    glow.addColorStop(0.25, "rgba(150,190,255,.25)");
    glow.addColorStop(1, "rgba(120,160,255,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = "lighter";
    const ray = (angle, len, width, alpha) => {
      g.save();
      g.translate(m, m);
      g.rotate(angle);
      const gr = g.createLinearGradient(-len, 0, len, 0);
      gr.addColorStop(0, "rgba(255,255,255,0)");
      gr.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(-len, 0); g.lineTo(0, -width); g.lineTo(len, 0); g.lineTo(0, width);
      g.fill();
      g.restore();
    };
    ray(0, m, 3.5, 1); ray(Math.PI / 2, m, 3.5, 1);
    ray(Math.PI / 4, m * 0.55, 2, 0.7); ray(-Math.PI / 4, m * 0.55, 2, 0.7);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTexture(), ...additive }));
  star.position.set(0, H + 0.15, 0);
  scene.add(star);

  // Ground: a slowly turning disc of stardust.
  const dust = (() => {
    const list = [];
    const N = small ? 2200 : 4500;
    for (let i = 0; i < N; i++) {
      const r = 0.4 + Math.pow(rand(), 0.6) * 11;
      const a = rand() * Math.PI * 2;
      const b = 0.35 + 0.4 * Math.exp(-r * 0.25);
      list.push({ pos: [Math.cos(a) * r, (rand() - 0.5) * 0.08, Math.sin(a) * r], color: [b * 0.8, b * 0.88, b], size: 0.05 + rand() * 0.07 });
    }
    const pts = makePoints(list);
    scene.add(pts);
    return pts;
  })();

  // Snow falls in the shader; a few big soft flakes near the camera give depth.
  {
    const N = small ? 800 : 1600;
    const pos = new Float32Array(N * 3), sp = new Float32Array(N), ph = new Float32Array(N), sz = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos.set([(rand() - 0.5) * 30, rand() * 16, (rand() - 0.5) * 26 - 2], i * 3);
      sp[i] = 0.25 + rand() * 0.6;
      ph[i] = rand() * 100;
      sz[i] = rand() < 0.05 ? 0.18 + rand() * 0.12 : 0.05 + rand() * 0.09;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSpeed", new THREE.BufferAttribute(sp, 1));
    g.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(sz, 1));
    const snow = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms,
      ...additive,
      vertexShader: `
        uniform float uTime; uniform float uScale;
        attribute float aSpeed; attribute float aPhase; attribute float aSize;
        varying float vA;
        void main(){
          vec3 p = position;
          p.y = mod(p.y - uTime * aSpeed, 16.0) - 2.0;
          p.x += sin(uTime * 0.5 + aPhase) * 0.4;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(aSize * uScale / -mv.z, 28.0);
          vA = aSize > 0.17 ? 0.28 : 0.75;
        }`,
      fragmentShader: `
        varying float vA;
        void main(){
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(vec3(0.92, 0.95, 1.0), smoothstep(0.5, 0.15, d) * vA);
        }`,
    }));
    snow.frustumCulled = false;
    scene.add(snow);
  }

  // Burst of sparkles from the star (envelope opening, each new couplet).
  const BURST = 160;
  const bGeo = new THREE.BufferGeometry();
  const bPos = new Float32Array(BURST * 3), bVel = new Float32Array(BURST * 3);
  bGeo.setAttribute("position", new THREE.BufferAttribute(bPos, 3));
  const bMat = new THREE.PointsMaterial({ size: 0.09, color: 0xfff1c9, opacity: 0, ...additive });
  const bPts = new THREE.Points(bGeo, bMat);
  bPts.frustumCulled = false;
  scene.add(bPts);
  let bAge = Infinity;
  const v = new THREE.Vector3();
  function burst() {
    if (reduceMotion) return;
    for (let i = 0; i < BURST; i++) {
      bPos.set([0, H + 0.15, 0], i * 3);
      v.randomDirection().multiplyScalar(1 + Math.random() * 2.6);
      bVel.set([v.x, v.y + 0.8, v.z], i * 3);
    }
    bGeo.attributes.position.needsUpdate = true;
    bAge = 0;
  }

  // ---------- Camera, sizing, loop ----------
  let target = 0, progress = 0, time = 0, last = performance.now();

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    uniforms.uScale.value = h * pr * 0.9;
  }
  resize();

  // Self-tuning: if the first couple of seconds run slowly, drop the resolution.
  let probeFrames = 0, probeTime = 0, tuned = false;
  function tune(dt) {
    if (tuned) return;
    probeFrames++;
    if (probeFrames > 20) probeTime += dt;
    if (probeFrames >= 140) {
      tuned = true;
      const avg = probeTime / (probeFrames - 20);
      if (avg > 0.024 && pr > 1) {
        pr = 1;
        renderer.setPixelRatio(pr);
        resize();
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tune(dt);
    time += reduceMotion ? dt * 0.25 : dt;
    uniforms.uTime.value = time;
    progress += (target - progress) * Math.min(1, dt * 2.5);

    tree.rotation.y = time * 0.12 + progress * Math.PI * 1.2;
    dust.rotation.y = time * 0.03;
    star.material.rotation = Math.sin(time * 0.4) * 0.15;
    star.scale.setScalar(2.3 + Math.sin(time * 2.2) * 0.2);

    const portrait = camera.aspect < 0.9;
    const dist = portrait ? 11.5 : 8.6;
    const aim = (portrait ? 3.1 : 3.75) + progress * 0.3;
    camera.position.set(Math.sin(time * 0.05) * 0.6, aim + 0.2, dist);
    camera.lookAt(0, aim, 0);

    if (bAge < 2.2) {
      bAge += dt;
      for (let i = 0; i < BURST; i++) {
        const k = i * 3;
        bVel[k + 1] -= 2.2 * dt;
        bPos[k] += bVel[k] * dt; bPos[k + 1] += bVel[k + 1] * dt; bPos[k + 2] += bVel[k + 2] * dt;
      }
      bGeo.attributes.position.needsUpdate = true;
      bMat.opacity = Math.max(0, 1 - bAge / 2.2);
    }

    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  return { setProgress: (p) => { target = p; }, burst, resize };
}
