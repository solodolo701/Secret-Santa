import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Small deterministic RNG so the forest looks the same on every visit.
function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

export function createScene(canvas, { reduceMotion = false } = {}) {
  const rand = rng(1225);
  const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  const pixelRatio = Math.min(window.devicePixelRatio, isSmall ? 1.5 : 1.75);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0b1530, 0.028);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 400);

  // ---------- Sky with stars and a faint aurora ----------
  const skyUniforms = { uTime: { value: 0 } };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uTime; varying vec3 vDir;
        void main(){
          float h = vDir.y;
          vec3 horizon = vec3(0.11, 0.16, 0.34);
          vec3 mid = vec3(0.035, 0.06, 0.16);
          vec3 top = vec3(0.01, 0.015, 0.05);
          vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.25, h));
          col = mix(col, top, smoothstep(0.25, 0.85, h));
          float a = atan(vDir.z, vDir.x);
          float wave = 0.5 + 0.5 * sin(a * 5.0 + uTime * 0.15 + sin(a * 11.0 - uTime * 0.1) * 0.8);
          float band = smoothstep(0.12, 0.28, h) * smoothstep(0.55, 0.3, h + 0.08 * sin(a * 3.0 + uTime * 0.05));
          col += vec3(0.05, 0.42, 0.3) * band * wave * 0.32;
          col += vec3(0.25, 0.1, 0.35) * band * (1.0 - wave) * 0.08;
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  scene.add(sky);

  function softDot(size = 64) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.25, "rgba(255,255,255,.8)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const dot = softDot();

  const starGeo = new THREE.BufferGeometry();
  const STARS = 1400;
  const starPos = new Float32Array(STARS * 3);
  const starPhase = new Float32Array(STARS);
  for (let i = 0; i < STARS; i++) {
    const v = new THREE.Vector3(rand() * 2 - 1, rand() * 0.95 + 0.05, rand() * 2 - 1).normalize().multiplyScalar(170);
    starPos.set([v.x, v.y, v.z], i * 3);
    starPhase[i] = rand() * 100;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("aPhase", new THREE.BufferAttribute(starPhase, 1));
  const stars = new THREE.Points(starGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: skyUniforms.uTime, uPR: { value: pixelRatio } },
    vertexShader: `attribute float aPhase; uniform float uTime; uniform float uPR; varying float vA;
      void main(){ vA = 0.45 + 0.55 * sin(uTime * (0.8 + fract(aPhase) * 2.0) + aPhase);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        gl_PointSize = (1.2 + fract(aPhase * 7.0) * 2.2) * uPR; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.97, 0.9), smoothstep(0.5, 0.0, d) * vA); }`,
  }));
  scene.add(stars);

  // Moon with a glow halo
  const moonPos = new THREE.Vector3(-55, 48, -110);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.45, 1.3), fog: false }));
  moon.position.copy(moonPos);
  scene.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xbfd2ff, transparent: true, opacity: 0.18, depthWrite: false, fog: false }));
  halo.scale.setScalar(40);
  halo.position.copy(moonPos);
  scene.add(halo);

  // ---------- Lights ----------
  scene.add(new THREE.HemisphereLight(0x8fa8ff, 0x22304f, 0.45));
  const moonLight = new THREE.DirectionalLight(0xc4d4ff, 1.05);
  moonLight.position.set(-9, 14, 6);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(isSmall ? 1024 : 2048, isSmall ? 1024 : 2048);
  Object.assign(moonLight.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  moonLight.shadow.bias = -0.0008;
  moonLight.shadow.normalBias = 0.03;
  scene.add(moonLight);

  const treeGlow = new THREE.PointLight(0xffb15c, 22, 11, 1.7);
  treeGlow.position.set(0, 2.6, 0);
  scene.add(treeGlow);

  // ---------- Snowy ground with gentle hills ----------
  const groundGeo = new THREE.PlaneGeometry(220, 220, 140, 140);
  groundGeo.rotateX(-Math.PI / 2);
  {
    const p = groundGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const r = Math.hypot(x, z);
      const hills = Math.sin(x * 0.09) * Math.cos(z * 0.07) * 1.6 + Math.sin(x * 0.23 + z * 0.17) * 0.4;
      p.setY(i, hills * smooth(7, 22, r) + smooth(30, 90, r) * 3.5);
    }
    groundGeo.computeVertexNormals();
  }
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: 0xb4c1e0, roughness: 0.9, metalness: 0 }));
  ground.receiveShadow = true;
  scene.add(ground);

  function smooth(a, b, x) {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  // ---------- Pine geometry with fringed, snow-tipped branches ----------
  const green = new THREE.Color(0x1f7040), deep = new THREE.Color(0x0b3019), snowCol = new THREE.Color(0xe6eeff);
  function tier(r, h, y, snowiness) {
    const g = new THREE.ConeGeometry(r, h, 36, 5, true);
    const p = g.attributes.position;
    const colors = [];
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      let vy = p.getY(i);
      const yN = (vy + h / 2) / h;
      const a = Math.atan2(z, x);
      const zig = 0.5 + 0.5 * Math.sin(a * 13);
      const spread = 1 + (1 - yN) * (0.12 * zig + 0.05 * Math.sin(a * 31));
      if (yN < 0.01) vy -= 0.16 * zig; // drooping branch tips
      p.setXYZ(i, x * spread, vy + y, z * spread);
      c.copy(deep).lerp(green, Math.min(1, 0.25 + yN * 0.4 + zig * 0.45));
      const tip = smooth(0.62, 0.95, zig) * smooth(0.5, 0.05, yN) * snowiness;
      c.lerp(snowCol, tip);
      colors.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }
  function pineGeometry(snowiness, tiers) {
    const parts = tiers.map(([r, h, y]) => tier(r, h, y, snowiness));
    const trunk = new THREE.CylinderGeometry(0.22, 0.32, 1, 8).translate(0, 0.5, 0);
    const tc = [];
    for (let i = 0; i < trunk.attributes.position.count; i++) tc.push(0.25, 0.15, 0.08);
    trunk.setAttribute("color", new THREE.Float32BufferAttribute(tc, 3));
    return mergeGeometries([trunk.toNonIndexed(), ...parts.map((p) => p.toNonIndexed())]);
  }
  const pineMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });

  // Hero tree
  const tree = new THREE.Group();
  const treeMesh = new THREE.Mesh(
    pineGeometry(0.4, [[2.35, 1.9, 1.55], [2.0, 1.8, 2.35], [1.65, 1.65, 3.1], [1.3, 1.5, 3.8], [0.95, 1.3, 4.45], [0.55, 1.0, 5.0]]),
    pineMat
  );
  treeMesh.castShadow = true;
  treeMesh.receiveShadow = true;
  tree.add(treeMesh);
  scene.add(tree);

  // Approximate tree surface radius at a height, for placing lights and ornaments.
  const surface = (y) => Math.max(0.12, 2.45 * (1 - (y - 0.7) / 4.9));

  // Fairy lights: a spiral of glowing bulbs
  const BULBS = 170;
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), BULBS);
  const bulbBase = [];
  const palette = [new THREE.Color(1, 0.72, 0.32), new THREE.Color(1, 0.25, 0.22), new THREE.Color(0.35, 0.7, 1), new THREE.Color(0.45, 1, 0.55), new THREE.Color(1, 0.9, 0.7)];
  {
    const m = new THREE.Matrix4();
    for (let i = 0; i < BULBS; i++) {
      const t = i / BULBS;
      const y = 0.75 + t * 4.55;
      const a = t * Math.PI * 2 * 6.5;
      const r = surface(y) + 0.04;
      m.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r);
      bulbs.setMatrixAt(i, m);
      bulbBase.push({ color: palette[i % palette.length], phase: rand() * 10, speed: 1.2 + rand() * 2.4 });
      bulbs.setColorAt(i, palette[i % palette.length]);
    }
  }
  tree.add(bulbs);

  // Shiny ornaments
  const ORN = 52;
  const ornaments = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 20, 14),
    new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.18, envMapIntensity: 1.4 }),
    ORN
  );
  ornaments.castShadow = true;
  {
    const ornColors = [0xd8343f, 0xe8b84a, 0xc9d3e2, 0x3b74c9, 0xb02a7a].map((c) => new THREE.Color(c));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3();
    for (let i = 0; i < ORN; i++) {
      const y = 0.9 + Math.pow(rand(), 1.25) * 4.1;
      const a = i * 2.399963 + rand() * 0.3; // golden angle spread
      const r = surface(y) - 0.02;
      pos.set(Math.cos(a) * r, y - 0.12, Math.sin(a) * r);
      s.setScalar(0.1 + rand() * 0.07);
      m.compose(pos, q, s);
      ornaments.setMatrixAt(i, m);
      ornaments.setColorAt(i, ornColors[i % ornColors.length]);
    }
  }
  tree.add(ornaments);

  // Star
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.2 : 0.48;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    i ? starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const starGeo3 = new THREE.ExtrudeGeometry(starShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 });
  starGeo3.center();
  const starMat = new THREE.MeshStandardMaterial({ color: 0xffd77a, emissive: 0xffc04a, emissiveIntensity: 3, metalness: 0.6, roughness: 0.3 });
  const star = new THREE.Mesh(starGeo3, starMat);
  star.position.set(0, 5.75, 0);
  tree.add(star);
  const starHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffcf7a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  starHalo.scale.setScalar(2.6);
  starHalo.position.copy(star.position);
  tree.add(starHalo);

  // ---------- Presents ----------
  function present(size, boxColor, ribbonColor, x, z, rot) {
    const g = new THREE.Group();
    const [w, h, d] = size;
    const boxMat = new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.55, metalness: 0.05 });
    const ribMat = new THREE.MeshStandardMaterial({ color: ribbonColor, roughness: 0.3, metalness: 0.5 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, h * 0.18, d * 1.05), boxMat);
    lid.position.y = h * 0.45;
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.07, h * 1.02, d * 0.14), ribMat);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.14, h * 1.02, d * 1.07), ribMat);
    const bowL = new THREE.Mesh(new THREE.TorusGeometry(w * 0.14, w * 0.045, 8, 20), ribMat);
    bowL.position.set(-w * 0.12, h * 0.6, 0);
    bowL.rotation.set(0, Math.PI / 2, 0.6);
    const bowR = bowL.clone();
    bowR.position.x = w * 0.12;
    bowR.rotation.z = -0.6;
    [box, lid, r1, r2, bowL, bowR].forEach((mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); });
    g.position.set(x, h / 2, z);
    g.rotation.y = rot;
    scene.add(g);
  }
  present([0.8, 0.6, 0.8], 0xb3202c, 0xf2cf7e, 1.9, 1.7, 0.4);
  present([0.6, 0.85, 0.6], 0x1f5fb0, 0xf4f4f4, 2.7, 0.7, -0.3);
  present([0.55, 0.45, 0.55], 0x2c8a55, 0xd8343f, 1.15, 2.35, 0.9);
  present([0.9, 0.5, 0.7], 0xe8b84a, 0x7a1220, -1.9, 1.8, -0.5);
  present([0.5, 0.5, 0.5], 0xf4f4f4, 0xd8343f, -1.05, 2.45, 0.2);
  present([0.65, 0.75, 0.65], 0x7a1a6e, 0xf2cf7e, -2.75, 0.6, 0.7);

  // ---------- Forest ring ----------
  const forestGeo = pineGeometry(0.55, [[1.9, 1.9, 1.4], [1.5, 1.7, 2.3], [1.05, 1.5, 3.1], [0.6, 1.2, 3.8]]);
  const FOREST = isSmall ? 70 : 110;
  const forest = new THREE.InstancedMesh(forestGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.2 }), FOREST);
  {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3();
    let n = 0;
    while (n < FOREST) {
      const a = rand() * Math.PI * 2;
      const r = 12 + Math.pow(rand(), 0.7) * 40;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z > 6 && Math.abs(x) < 9) continue; // keep the camera's foreground open
      const sc = 0.9 + rand() * 1.6;
      pos.set(x, groundHeight(x, z) - 0.1, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28);
      s.set(sc, sc * (0.9 + rand() * 0.4), sc);
      m.compose(pos, q, s);
      forest.setMatrixAt(n++, m);
    }
  }
  scene.add(forest);

  function groundHeight(x, z) {
    const r = Math.hypot(x, z);
    const hills = Math.sin(x * 0.09) * Math.cos(z * 0.07) * 1.6 + Math.sin(x * 0.23 + z * 0.17) * 0.4;
    return hills * smooth(7, 22, r) + smooth(30, 90, r) * 3.5;
  }

  // ---------- A small cabin with lit windows ----------
  {
    const cabin = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x5b3a26, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xf0f4ff, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2, 2.6), wood);
    body.position.y = 1;
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 2.4, 1.6, 4, 1), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.3, 1, 1.05);
    roof.position.y = 2.8;
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1, 0.4), new THREE.MeshStandardMaterial({ color: 0x7a3b2e }));
    chimney.position.set(0.8, 3.2, 0.3);
    const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, 0.7), toneMapped: false });
    [-0.8, 0.8].forEach((x) => {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), winMat);
      w.position.set(x, 1.15, 1.31);
      cabin.add(w);
    });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.1), new THREE.MeshStandardMaterial({ color: 0x3a2416 }));
    door.position.set(0, 0.55, 1.305);
    [body, roof, chimney, door].forEach((m) => { m.castShadow = true; m.receiveShadow = true; cabin.add(m); });
    const cabinLight = new THREE.PointLight(0xffa64d, 8, 7, 1.8);
    cabinLight.position.set(0, 1.2, 2.2);
    cabin.add(cabinLight);
    cabin.position.set(-8.5, groundHeight(-8.5, -9), -9);
    cabin.rotation.y = 0.55;
    scene.add(cabin);
  }

  // ---------- Snowfall (animated in the shader) ----------
  const SNOW = isSmall ? 2600 : 4200;
  const snowGeo = new THREE.BufferGeometry();
  const sp = new Float32Array(SNOW * 3), sSpeed = new Float32Array(SNOW), sPhase = new Float32Array(SNOW), sScale = new Float32Array(SNOW);
  for (let i = 0; i < SNOW; i++) {
    sp.set([(rand() - 0.5) * 50, rand() * 22, (rand() - 0.5) * 50], i * 3);
    sSpeed[i] = 0.35 + rand() * 0.9;
    sPhase[i] = rand() * 100;
    sScale[i] = 0.5 + rand() * rand() * 1.8;
  }
  snowGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  snowGeo.setAttribute("aSpeed", new THREE.BufferAttribute(sSpeed, 1));
  snowGeo.setAttribute("aPhase", new THREE.BufferAttribute(sPhase, 1));
  snowGeo.setAttribute("aScale", new THREE.BufferAttribute(sScale, 1));
  const snowUniforms = { uTime: { value: 0 }, uSize: { value: 0.11 * pixelRatio * window.innerHeight } };
  const snow = new THREE.Points(snowGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: snowUniforms,
    vertexShader: `
      uniform float uTime; uniform float uSize;
      attribute float aSpeed; attribute float aPhase; attribute float aScale;
      varying float vFade;
      void main(){
        vec3 p = position;
        p.y = mod(p.y - uTime * aSpeed, 22.0);
        p.x += sin(uTime * 0.6 + aPhase) * 0.45;
        p.z += cos(uTime * 0.45 + aPhase * 1.3) * 0.35;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * aScale / -mv.z;
        vFade = smoothstep(0.0, 1.5, p.y) * smoothstep(45.0, 12.0, -mv.z);
      }`,
    fragmentShader: `
      varying float vFade;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d);
        gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), a * 0.85 * vFade);
      }`,
  }));
  snow.frustumCulled = false;
  scene.add(snow);

  // ---------- Sparkle burst for each new couplet ----------
  const BURST = 220;
  const burstGeo = new THREE.BufferGeometry();
  const bp = new Float32Array(BURST * 3), bv = new Float32Array(BURST * 3);
  burstGeo.setAttribute("position", new THREE.BufferAttribute(bp, 3));
  const burstMat = new THREE.PointsMaterial({
    size: 0.2, map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    color: new THREE.Color(2.4, 1.8, 0.8), opacity: 0,
  });
  const burstPts = new THREE.Points(burstGeo, burstMat);
  burstPts.frustumCulled = false;
  scene.add(burstPts);
  let burstAge = Infinity;
  const tmp = new THREE.Vector3();

  function burst() {
    if (reduceMotion) return;
    for (let i = 0; i < BURST; i++) {
      bp.set([star.position.x, star.position.y, star.position.z], i * 3);
      tmp.randomDirection().multiplyScalar(1.5 + Math.random() * 4);
      bv.set([tmp.x, tmp.y + 2, tmp.z], i * 3);
    }
    burstGeo.attributes.position.needsUpdate = true;
    const hue = [0.11, 0.0, 0.55, 0.33][Math.floor(Math.random() * 4)];
    burstMat.color.setHSL(hue, 0.9, 0.6).multiplyScalar(2.6);
    burstAge = 0;
  }

  // ---------- Post-processing ----------
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.9, 0.5, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- Camera & loop ----------
  let progress = 0;
  let time = 0;
  const color = new THREE.Color();

  function setProgress(p) { progress = p; }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloom.resolution.set(w, h);
    snowUniforms.uSize.value = 0.11 * pixelRatio * h;
  }
  resize();

  function render(dt) {
    time += reduceMotion ? dt * 0.3 : dt;
    skyUniforms.uTime.value = time;
    snowUniforms.uTime.value = time;

    // A slow orbit that rises and pulls in as the poem unfolds.
    const portrait = camera.aspect < 0.85;
    const angle = 0.25 + progress * Math.PI * 1.5 + Math.sin(time * 0.15) * 0.03;
    const dist = (portrait ? 13.5 : 10.5) - progress * 2.2;
    const height = 2.2 + progress * 2.6 + Math.sin(time * 0.3) * 0.08;
    camera.position.set(Math.sin(angle) * dist, height, Math.cos(angle) * dist);
    camera.lookAt(0, 3.0 + progress * 0.5, 0);

    // Fairy lights twinkle.
    for (let i = 0; i < BULBS; i++) {
      const b = bulbBase[i];
      const k = 0.55 + 0.45 * Math.sin(time * b.speed + b.phase);
      color.copy(b.color).multiplyScalar(1.2 + k * 2.6);
      bulbs.setColorAt(i, color);
    }
    bulbs.instanceColor.needsUpdate = true;

    star.rotation.y = time * 0.7;
    starMat.emissiveIntensity = 2.6 + Math.sin(time * 2.5) * 0.6;
    starHalo.material.opacity = 0.45 + Math.sin(time * 2.5) * 0.12;
    treeGlow.intensity = 20 + Math.sin(time * 3.1) * 2;

    if (burstAge < 2.4) {
      burstAge += dt;
      for (let i = 0; i < BURST; i++) {
        const k = i * 3;
        bv[k + 1] -= 3.5 * dt;
        bv[k] *= 0.985; bv[k + 2] *= 0.985;
        bp[k] += bv[k] * dt;
        bp[k + 1] += bv[k + 1] * dt;
        bp[k + 2] += bv[k + 2] * dt;
      }
      burstGeo.attributes.position.needsUpdate = true;
      burstMat.opacity = Math.max(0, 1 - burstAge / 2.4);
    }

    composer.render(dt);
  }

  return { setProgress, burst, resize, render };
}
