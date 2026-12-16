import * as THREE from "three";

// Out-of-focus Christmas tree lights behind the card, like a photo with a shallow
// depth of field. Only a few hundred soft discs, so it stays light on phones.

function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

export function createScene(canvas, { reduceMotion = false } = {}) {
  const rand = rng(1712);
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
  let pr = Math.min(window.devicePixelRatio, small ? 1.5 : 1.75);
  renderer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0, 10);

  const uniforms = { uTime: { value: 0 }, uScale: { value: 1 }, uPulse: { value: 0 }, uMax: { value: 200 } };

  // Lights arranged like a tall tree behind the card, plus a scatter of room lights.
  const lights = [];
  const warm = [[1.0, 0.72, 0.36], [1.0, 0.6, 0.28], [1.0, 0.82, 0.5], [1.0, 0.9, 0.7]];
  const accent = [[0.95, 0.28, 0.22], [0.98, 0.42, 0.3], [0.45, 0.8, 0.45]];
  const TREE = small ? 110 : 160;
  for (let i = 0; i < TREE; i++) {
    const h = rand();
    const y = -3.2 + h * 9.5;
    const half = (1 - h) * 4.8 + 0.3;
    const x = (rand() * 2 - 1) * half;
    const z = -4 - rand() * 4;
    const c = rand() < 0.22 ? accent[Math.floor(rand() * accent.length)] : warm[Math.floor(rand() * warm.length)];
    lights.push({ pos: [x, y, z], color: c, size: 0.45 + rand() * 0.85, phase: rand() * 10, bright: 0.55 + rand() * 0.5 });
  }
  const ROOM = small ? 40 : 70;
  for (let i = 0; i < ROOM; i++) {
    const side = rand() < 0.5 ? -1 : 1;
    lights.push({
      pos: [side * (4 + rand() * 7), -2 + rand() * 9, -6 - rand() * 5],
      color: warm[Math.floor(rand() * warm.length)],
      size: 0.8 + rand() * 1.4,
      phase: rand() * 10,
      bright: 0.25 + rand() * 0.35,
    });
  }

  const n = lights.length;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), phase = new Float32Array(n), bright = new Float32Array(n);
  lights.forEach((l, i) => {
    pos.set(l.pos, i * 3);
    col.set(l.color, i * 3);
    size[i] = l.size;
    phase[i] = l.phase;
    bright[i] = l.bright;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  geo.setAttribute("aBright", new THREE.BufferAttribute(bright, 1));

  const bokeh = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime; uniform float uScale; uniform float uPulse; uniform float uMax;
      attribute vec3 color; attribute float aSize; attribute float aPhase; attribute float aBright;
      varying vec3 vColor; varying float vA;
      void main(){
        vec3 p = position;
        p.x += sin(uTime * 0.15 + aPhase) * 0.12;
        p.y += cos(uTime * 0.12 + aPhase * 1.3) * 0.1;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(aSize * uScale / -mv.z, uMax);
        float tw = 0.75 + 0.25 * sin(uTime * (0.6 + fract(aPhase) * 1.2) + aPhase * 6.28);
        vA = aBright * tw * (1.0 + uPulse * 0.6);
        vColor = color;
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0;
        // A lens bokeh disc: flat body, slightly brighter rim, soft edge.
        float body = smoothstep(1.0, 0.82, d);
        float rim = smoothstep(0.62, 0.9, d) * body * 0.35;
        gl_FragColor = vec4(vColor, (body * 0.32 + rim) * vA);
      }`,
  }));
  bokeh.frustumCulled = false;
  scene.add(bokeh);

  // A few tiny sparkles drifting in the foreground air.
  const DUST = small ? 60 : 110;
  const dpos = new Float32Array(DUST * 3), dph = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) {
    dpos.set([(rand() - 0.5) * 12, (rand() - 0.5) * 9, rand() * 3], i * 3);
    dph[i] = rand() * 100;
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute("position", new THREE.BufferAttribute(dpos, 3));
  dGeo.setAttribute("aPhase", new THREE.BufferAttribute(dph, 1));
  const dust = new THREE.Points(dGeo, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime; uniform float uScale;
      attribute float aPhase; varying float vA;
      void main(){
        vec3 p = position;
        p.y = mod(p.y + 4.5 - uTime * 0.05 - aPhase * 0.01, 9.0) - 4.5;
        p.x += sin(uTime * 0.3 + aPhase) * 0.3;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(0.05 * uScale / -mv.z, 6.0);
        vA = 0.35 + 0.35 * sin(uTime * 1.3 + aPhase);
      }`,
    fragmentShader: `
      varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 0.9, 0.7, smoothstep(0.5, 0.0, d) * vA); }`,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  // ---------- Sizing, tuning, loop ----------
  let target = 0, progress = 0, time = 0, last = performance.now(), pulse = 0;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    uniforms.uScale.value = h * pr * 0.55;
    uniforms.uMax.value = 170 * pr;
  }
  resize();

  // If the first couple of seconds run slowly, drop the resolution.
  let probeFrames = 0, probeTime = 0, tuned = false;
  function tune(dt) {
    if (tuned) return;
    probeFrames++;
    if (probeFrames > 20) probeTime += dt;
    if (probeFrames >= 140) {
      tuned = true;
      if (probeTime / (probeFrames - 20) > 0.024 && pr > 1) {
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
    progress += (target - progress) * Math.min(1, dt * 2);
    pulse = Math.max(0, pulse - dt * 0.8);
    uniforms.uPulse.value = pulse;

    // Slow drift, as if the camera breathes; scrolling pans a little.
    camera.position.x = Math.sin(time * 0.07) * 0.25 + (progress - 0.5) * 0.8;
    camera.position.y = Math.cos(time * 0.05) * 0.15 + 0.5;
    camera.lookAt(camera.position.x * 0.5, 1.2, -6);

    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  return {
    setProgress: (p) => { target = p; },
    burst: () => { if (!reduceMotion) pulse = 1; },
    resize,
  };
}
