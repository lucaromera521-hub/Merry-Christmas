import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

function hashValue(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return Math.abs(hash >>> 0);
}

export class SupernovaScene {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas;
    this.quality = quality;
    this.clock = new THREE.Clock();
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.hidden = false;
    this.ornaments = [];
    this.anchorIndex = 0;
    this.anchors = [];
    this.starBreath = 0;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', alpha: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x050608, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x090a10, 0.032);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
    this.cameraTarget = new THREE.Vector3(0, 4.05, 0);
    this.heroPosition = new THREE.Vector3(0, 4.35, 17.2);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.addEventListener('start', () => { this.autoOrbit = false; });
    this.controls.addEventListener('end', () => {});
    this.controls.minDistance = 8;
    this.controls.maxDistance = 24;
    this.controls.minPolarAngle = Math.PI * 0.28;
    this.controls.maxPolarAngle = Math.PI * 0.68;
    this.controls.target.copy(this.cameraTarget);
    this.autoOrbit = true;

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.18, 0.28, 1.08);
    this.composer.addPass(this.bloomPass);

    this.createEnvironment();
    this.createTree();
    this.createParticles();
    this.resize();
    this.animate();
  }

  createEnvironment() {
    const ambient = new THREE.HemisphereLight(0xb7d4c1, 0x17100f, 1.55);
    this.scene.add(ambient);

    const key = new THREE.SpotLight(0xffe7ad, 260, 38, Math.PI / 4.4, 0.58, 1.25);
    key.position.set(-5, 11, 9);
    key.target.position.set(0, 3.8, 0);
    if (this.quality === 'high') {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0001;
    }
    this.scene.add(key, key.target);

    const rim = new THREE.DirectionalLight(0x6aaeff, 3.2);
    rim.position.set(5, 7, -7);
    this.scene.add(rim);

    this.colorLights = [];
    for (const [color, position] of [
      [0xff3e6c, [-5.5, 4.2, 4]],
      [0x3ca8ff, [5.2, 5.4, 3]],
      [0xd44cff, [-3.8, 7.5, -3]],
      [0x49ffc2, [3.8, 2.6, 5]],
    ]) {
      const light = new THREE.PointLight(color, 3.2, 8, 2);
      light.position.set(...position);
      this.scene.add(light);
      this.colorLights.push(light);
    }

    const platformGeometry = new THREE.CylinderGeometry(4.8, 5.2, 0.18, 64);
    const platformMaterial = new THREE.MeshStandardMaterial({ color: 0x17140f, metalness: 0.75, roughness: 0.22 });
    this.platform = new THREE.Mesh(platformGeometry, platformMaterial);
    this.platform.position.y = -0.12;
    this.platform.receiveShadow = true;
    this.scene.add(this.platform);

    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xd4af37, transparent: true, opacity: 0.48 });
    for (const radius of [4.9, 5.35]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.018, 8, 96), ringMaterial);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.02;
      this.scene.add(ring);
    }

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(18, 64),
      new THREE.MeshStandardMaterial({ color: 0x090a09, roughness: 0.74, metalness: 0.16 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.22;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  createTree() {
    this.tree = new THREE.Group();

    const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x352214, roughness: 0.88, metalness: 0.02 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.7, 7.8, 12), trunkMaterial);
    trunk.position.y = 3.9;
    trunk.castShadow = true;
    this.tree.add(trunk);

    const foliageCount = this.quality === 'low' ? 1200 : this.quality === 'medium' ? 2200 : 3600;
    const foliageGeometry = new THREE.ConeGeometry(0.018, 0.58, 3);
    const foliageMaterial = new THREE.MeshStandardMaterial({
      color: 0x1d5a35,
      roughness: 0.58,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const foliage = new THREE.InstancedMesh(foliageGeometry, foliageMaterial, foliageCount);
    foliage.castShadow = this.quality === 'high';
    foliage.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < foliageCount; i++) {
      const level = Math.random();
      const y = 0.55 + level * 7.25;
      const normalized = y / 8;
      const radiusLimit = 3.15 * (1 - normalized * 0.82);
      const angle = Math.random() * Math.PI * 2;
      const radius = radiusLimit * Math.sqrt(Math.random()) * (0.42 + Math.random() * 0.58);
      dummy.position.set(Math.cos(angle) * radius, y + (Math.random() - 0.5) * 0.42, Math.sin(angle) * radius);
      const scale = 0.75 + Math.random() * 1.15;
      dummy.scale.set(scale, scale * (0.9 + Math.random() * 0.5), scale);
      dummy.rotation.set(Math.random() * 1.8 - 0.9, angle, Math.random() * 1.2 - 0.6);
      dummy.updateMatrix();
      foliage.setMatrixAt(i, dummy.matrix);
    }
    foliage.instanceMatrix.needsUpdate = true;
    foliage.instanceColor = null;
    const greens = [0x12351f, 0x1d5632, 0x2d7043, 0x0d2818];
    for (let i = 0; i < foliageCount; i++) {
      foliage.setColorAt(i, new THREE.Color(greens[i % greens.length]).multiplyScalar(1 + (i % 11 === 0 ? 0.28 : 0)));
    }
    if (foliage.instanceColor) foliage.instanceColor.needsUpdate = true;
    this.tree.add(foliage);

    this.createBranchLevels();
    this.createGarlands();
    this.createLights();
    this.createStar();

    this.scene.add(this.tree);
  }

  createBranchLevels() {
    const branchCount = this.quality === 'low' ? 150 : 280;
    const geometry = new THREE.ConeGeometry(0.035, 1.25, 5);
    const material = new THREE.MeshStandardMaterial({ color: 0x294635, roughness: 0.86 });
    const branches = new THREE.InstancedMesh(geometry, material, branchCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < branchCount; i++) {
      const ring = i % 26;
      const y = 0.9 + ring * 0.27;
      const angle = (i / branchCount) * Math.PI * 52 + (ring % 3) * 0.18;
      const normalized = y / 8;
      const radius = 2.9 * (1 - normalized * 0.78);
      dummy.position.set(Math.cos(angle) * radius * 0.58, y, Math.sin(angle) * radius * 0.58);
      dummy.scale.set(1, 1.15 + radius * 0.12, 1);
      dummy.rotation.set(Math.PI / 2.8, -angle, 0);
      dummy.updateMatrix();
      branches.setMatrixAt(i, dummy.matrix);

      if (i % 7 === 0) {
        this.anchors.push(new THREE.Vector3(
          Math.cos(angle) * radius * 0.72,
          y + 0.15,
          Math.sin(angle) * radius * 0.72
        ));
      }
    }
    this.tree.add(branches);
  }

  createGarlands() {
    this.garlands = [];
    const palette = [0xffd36a, 0xff4f67, 0x49a8ff];

    for (let strand = 0; strand < 3; strand++) {
      const points = [];
      for (let i = 0; i <= 42; i++) {
        const t = i / 42;
        const y = 0.75 + t * 7.05;
        const normalized = y / 8;
        const radius = 2.95 * (1 - normalized * 0.82) + 0.16;
        const angle = t * Math.PI * 5.2 + strand * (Math.PI * 0.66);
        points.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
      }

      const curve = new THREE.CatmullRomCurve3(points);
      const geometry = new THREE.TubeGeometry(curve, 90, 0.012, 5, false);
      const material = new THREE.MeshBasicMaterial({ color: palette[strand], transparent: true, opacity: 0.46 });
      const strandMesh = new THREE.Mesh(geometry, material);
      this.tree.add(strandMesh);
      this.garlands.push(strandMesh);

      const bulbCount = this.quality === 'low' ? 14 : 24;
      const bulbGeometry = new THREE.IcosahedronGeometry(0.045, 1);
      const bulbMaterial = new THREE.MeshStandardMaterial({ color: palette[strand], emissive: palette[strand], emissiveIntensity: 0.48, roughness: 0.24 });
      const bulbs = new THREE.InstancedMesh(bulbGeometry, bulbMaterial, bulbCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < bulbCount; i++) {
        const point = curve.getPoint((i + 0.5) / bulbCount);
        dummy.position.copy(point);
        const size = 0.75 + (i % 3) * 0.18;
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        bulbs.setMatrixAt(i, dummy.matrix);
      }
      this.tree.add(bulbs);
    }
  }

  createLights() {
    const count = this.quality === 'low' ? 260 : this.quality === 'medium' ? 420 : 620;
    const palette = [0xffd36a, 0xfff1c4, 0xff4f67, 0x49a8ff, 0x78f0c1, 0xe06cff, 0x4de8ff];
    const geometry = new THREE.IcosahedronGeometry(0.055, 1);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffdf91,
      emissive: 0xf3b84b,
      vertexColors: true,
      emissiveIntensity: 0.38,
      roughness: 0.2,
    });
    this.lightInstances = new THREE.InstancedMesh(geometry, material, count);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < count; i++) {
      const level = 0.45 + Math.random() * 7.1;
      const normalized = level / 8;
      const radius = 2.98 * (1 - normalized * 0.82) * (0.82 + Math.random() * 0.18);
      const angle = Math.random() * Math.PI * 2;
      dummy.position.set(Math.cos(angle) * radius, level, Math.sin(angle) * radius);
      const size = 0.72 + Math.random() * 0.82;
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      this.lightInstances.setMatrixAt(i, dummy.matrix);
      this.lightInstances.setColorAt(i, new THREE.Color(palette[i % palette.length]).multiplyScalar(i % 9 === 0 ? 1.4 : 1));
    }
    this.tree.add(this.lightInstances);

    this.warmLights = [];
    for (const position of [[-2.8, 5, 3], [2.7, 4.2, 3.2], [-1.5, 7.2, 2.1]]) {
      const light = new THREE.PointLight(0xffc86a, 1.15, 5.5, 2);
      light.position.set(...position);
      this.tree.add(light);
      this.warmLights.push(light);
    }
  }

  createOrnaments() {
    const count = this.quality === 'low' ? 35 : this.quality === 'medium' ? 55 : 85;
    const geometry = new THREE.IcosahedronGeometry(0.13, 2);
    const gold = new THREE.MeshPhysicalMaterial({ color: 0xffd86d, emissive: 0x5a3308, emissiveIntensity: 0.32, metalness: 0.92, roughness: 0.14, clearcoat: 0.8 });
    const ruby = new THREE.MeshPhysicalMaterial({ color: 0xb51e3b, emissive: 0x4b0711, emissiveIntensity: 0.22, metalness: 0.74, roughness: 0.18, clearcoat: 0.9 });
    const blue = new THREE.MeshPhysicalMaterial({ color: 0x477dff, emissive: 0x071b66, emissiveIntensity: 0.25, metalness: 0.7, roughness: 0.2, clearcoat: 0.8 });

    for (let i = 0; i < count; i++) {
      const level = 1.15 + Math.random() * 6.45;
      const normalized = level / 8;
      const radius = 2.62 * (1 - normalized * 0.82);
      const angle = Math.random() * Math.PI * 2;
      const ornamentMaterial = i % 5 === 0 ? ruby : i % 7 === 0 ? blue : gold;
      const ornament = new THREE.Mesh(geometry, ornamentMaterial);
      ornament.position.set(Math.cos(angle) * radius, level, Math.sin(angle) * radius);
      ornament.scale.setScalar(0.75 + Math.random() * 0.75);
      ornament.castShadow = this.quality === 'high';
      ornament.userData.baseY = ornament.position.y;
      this.ornaments.push(ornament);
      this.tree.add(ornament);
    }
  }

  createStar() {
    const shape = new THREE.Shape();
    const points = 5;
    for (let i = 0; i < points * 2; i++) {
      const angle = i * Math.PI / points + Math.PI / 2;
      const radius = i % 2 === 0 ? 0.62 : 0.26;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.13, bevelEnabled: true, bevelSize: 0.055, bevelThickness: 0.04, bevelSegments: 2 });
    geometry.center();
    const material = new THREE.MeshPhysicalMaterial({ color: 0xffd76a, emissive: 0x8a4d06, emissiveIntensity: 0.18, metalness: 0.82, roughness: 0.18 });
    this.star = new THREE.Mesh(geometry, material);
    this.star.position.set(0, 8.48, 0);
    this.star.scale.setScalar(1.28);
    this.tree.add(this.star);

    this.starLight = new THREE.PointLight(0xffc75c, 1.2, 7, 2);
    this.starLight.position.copy(this.star.position);

    const rays = new THREE.Group();
    const rayMaterial = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 12; i++) {
      const ray = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 1.25, 3, 6), rayMaterial);
      const angle = i / 12 * Math.PI * 2;
      ray.position.set(Math.cos(angle) * 0.95, 8.48 + Math.sin(angle) * 0.95, 0);
      ray.rotation.z = -angle;
      rays.add(ray);
    }
    this.starRays = rays;
    this.tree.add(rays);
    this.tree.add(this.starLight);
  }

  createParticles() {
    const count = this.quality === 'low' ? 120 : this.quality === 'medium' ? 220 : 380;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = Math.random() * 11;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 12;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color: 0xf5d78e, size: 0.018, transparent: true, opacity: 0.65, depthWrite: false });
    this.particles = new THREE.Points(geometry, material);
    this.scene.add(this.particles);
  }

  createNameTexture(name, batchLabel) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = 'rgba(20,17,10,.94)';
    context.beginPath();
    context.roundRect(18, 18, 476, 220, 24);
    context.fill();
    context.strokeStyle = '#f5d78e';
    context.lineWidth = 6;
    context.stroke();
    context.fillStyle = '#fff2cf';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '600 58px Cairo, Arial, sans-serif';
    context.direction = 'rtl';
    const displayName = name.length > 24 ? `${name.slice(0, 22)}…` : name;
    context.fillText(displayName, 256, 118, 450);
    context.fillStyle = '#c7b985';
    context.font = '500 26px Cairo, Arial, sans-serif';
    context.fillText(batchLabel, 256, 190);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return texture;
  }

  getStableAnchor(participantId, ornamentSlot = null) {
    if (Number.isInteger(ornamentSlot) && ornamentSlot >= 1) {
      const index = (ornamentSlot - 1) % this.anchors.length;
      return { anchor: this.anchors[index].clone(), index };
    }
    let hash = 0;
    for (let i = 0; i < participantId.length; i++) hash = (hash * 31 + participantId.charCodeAt(i)) >>> 0;
    for (let offset = 0; offset < this.anchors.length; offset++) {
      const index = (hash + offset) % this.anchors.length;
      const occupied = this.ornaments.some((item) => item.userData.anchorIndex === index);
      if (!occupied) return { anchor: this.anchors[index].clone(), index };
    }
    const index = hash % this.anchors.length;
    return { anchor: this.anchors[index].clone(), index };
  }

  addNameOrnament(name, batchLabel, participantId = name, ornamentSlot = null, ornamentColor = null) {
    if (!this.anchors.length) return null;
    const existing = this.ornaments.find((item) => item.userData.participantId === participantId);
    if (existing) return { group: existing, anchor: existing.userData.anchor };

    const { anchor, index } = this.getStableAnchor(participantId, ornamentSlot);
    const group = new THREE.Group();

    const ballPalette = [0xd4af37, 0x9f1f32, 0x1d6a45, 0x9aa7b2];
    if (ornamentColor) ballPalette[index % ballPalette.length] = Number.parseInt(String(ornamentColor).replace('#', ''), 16);
    const ballMaterial = new THREE.MeshPhysicalMaterial({
      color: ballPalette[index % ballPalette.length],
      metalness: 0.82,
      roughness: 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 16), ballMaterial);
    ball.castShadow = true;
    group.add(ball);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.095, 0.09, 16),
      new THREE.MeshPhysicalMaterial({ color: 0xf5d78e, metalness: 0.92, roughness: 0.12 })
    );
    cap.position.y = 0.28;
    group.add(cap);

    const loop = new THREE.Mesh(
      new THREE.TorusGeometry(0.07, 0.012, 8, 20),
      new THREE.MeshPhysicalMaterial({ color: 0xf5d78e, metalness: 0.95, roughness: 0.12 })
    );
    loop.position.y = 0.39;
    group.add(loop);

    const nameTexture = this.createNameTexture(name, batchLabel);
    const namePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.45),
      new THREE.MeshBasicMaterial({ map: nameTexture, transparent: true, depthWrite: true, side: THREE.DoubleSide })
    );
    namePlane.position.set(0, 0, 0.245);
    namePlane.scale.set(1.0, 1.0, 1.0);
    group.add(namePlane);

    const ribbon = new THREE.Mesh(
      new THREE.TorusGeometry(0.205, 0.014, 8, 28),
      new THREE.MeshPhysicalMaterial({ color: 0xf5d78e, metalness: 0.82, roughness: 0.16 })
    );
    ribbon.rotation.x = Math.PI / 2;
    ribbon.position.y = -0.02;
    group.add(ribbon);

    const thread = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: 0xb99a48, metalness: 0.8, roughness: 0.25 })
    );
    thread.position.y = 0.18;
    group.add(thread);

    anchor.y -= 0.05;
    group.position.copy(anchor).add(new THREE.Vector3(0, 0.08, 0));
    group.rotation.y = Math.atan2(anchor.x, anchor.z);
    group.scale.setScalar(0.82);
    group.userData.participantId = participantId;
    group.userData.name = name;
    group.userData.batch = batchLabel;
    group.userData.anchor = anchor;
    group.userData.anchorIndex = index;
    group.userData.phase = (hashValue(participantId) % 628) / 100;
    this.tree.add(group);
    this.ornaments.push(group);

    return { group, anchor };
  }

  moveCamera(position, target, duration = 1.8) {
    if (!window.gsap) return;
    window.gsap.to(this.camera.position, { x: position.x, y: position.y, z: position.z, duration, ease: 'power3.inOut' });
    window.gsap.to(this.cameraTarget, { x: target.x, y: target.y, z: target.z, duration, ease: 'power3.inOut' });
  }

  findOrnament(participantId) {
    const ornament = this.ornaments.find((item) => item.userData.participantId === participantId);
    if (!ornament) return false;
    this.focusOrnament(ornament);
    return true;
  }

  resetCamera() {
    this.autoOrbit = !this.reducedMotion;
    this.moveCamera(this.heroPosition, this.cameraTarget, 2.2);
  }

  focusOrnament(ornament) {
    if (!ornament) return;
    this.autoOrbit = false;
    const world = new THREE.Vector3();
    ornament.getWorldPosition(world);
    const direction = world.clone().normalize().multiplyScalar(7.2);
    const position = new THREE.Vector3(direction.x, 4.2, direction.z);
    this.moveCamera(position, world, 1.8);
  }

  enterHero() {
    this.moveCamera(this.heroPosition, this.cameraTarget, 2.4);
  }

  setLightingState(state) {
    this.lightingState = state;
    if (state === 'registrationReaction') {
      this.renderer.toneMappingExposure = 1.02;
      if (window.gsap) window.gsap.to(this, { duration: 4.2, onComplete: () => { this.renderer.toneMappingExposure = 1.08; this.lightingState = 'ambientGold'; } });
    } else if (state === 'countdownBuild') {
      this.bloomPass.strength = 0.24;
    } else if (state === 'winnerReveal' || state === 'midnightCelebration') {
      this.bloomPass.strength = 0.32;
      this.bloomPass.radius = 0.42;
    } else {
      this.bloomPass.strength = 0.18;
      this.bloomPass.radius = 0.28;
      this.renderer.toneMappingExposure = 0.92;
    }
  }

  resize() {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality === 'low' ? 1 : 1.5));
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.fov = width < 600 ? 44 : 34;
    this.camera.updateProjectionMatrix();

    if (width < 600) {
      this.heroPosition.set(0, 4.35, 20.2);
      this.camera.fov = 46;
    } else if (width < 1100) {
      this.heroPosition.set(0, 4.35, 18.2);
      this.camera.fov = 40;
    } else {
      this.heroPosition.set(0, 4.35, 17.2);
      this.camera.fov = 38;
    }
    this.camera.position.copy(this.heroPosition);
    this.controls.target.copy(this.cameraTarget);
    this.controls.update();
    this.camera.lookAt(this.cameraTarget);
  }

  animate() {
    this.animationFrame = requestAnimationFrame(() => this.animate());
    if (this.hidden) return;

    const delta = Math.min(this.clock.getDelta(), 0.033);
    const elapsed = this.clock.elapsedTime;

    if (!this.reducedMotion) {
      this.camera.position.x += (Math.sin(elapsed * 0.08) * 0.09 - (this.camera.position.x - this.heroPosition.x) * 0.001) * delta;
      this.tree.rotation.y = Math.sin(elapsed * 0.12) * 0.018;
      this.star.rotation.z = elapsed * 0.08;
      this.star.scale.setScalar(1.28 + this.starBreath * 0.018);
      this.particles.rotation.y = elapsed * 0.006;
      this.particles.material.opacity = 0.72 + Math.sin(elapsed * 0.8) * 0.16;

      const positions = this.particles.geometry.attributes.position;
      for (let i = 1; i < positions.count; i += 12) {
        positions.array[i * 3 + 1] += delta * 0.018;
      }
      positions.needsUpdate = true;

      for (let i = 0; i < this.ornaments.length; i++) {
        const ornament = this.ornaments[i];
        if (ornament.userData.phase !== undefined) {
          ornament.rotation.z = Math.sin(elapsed * 0.7 + ornament.userData.phase) * 0.035;
        }
      }

      if (this.lightInstances) {
        this.lightInstances.material.emissiveIntensity = 0.38 + Math.sin(elapsed * 1.8) * 0.08;
        this.lightFrame = (this.lightFrame || 0) + 1;
        if (this.lightFrame % 12 === 0) {
          const palette = [0xffd36a, 0xfff1c4, 0xff4f67, 0x49a8ff, 0x78f0c1, 0xe06cff, 0x4de8ff];
          const chase = Math.floor(elapsed * 3) % palette.length;
          for (let i = 0; i < this.lightInstances.count; i += 7) {
            const colorIndex = (Math.floor(i / 7) + chase) % palette.length;
            const color = new THREE.Color(palette[colorIndex]);
            this.lightInstances.setColorAt(i, color);
          }
          if (this.lightInstances.instanceColor) this.lightInstances.instanceColor.needsUpdate = true;
        }
      }
      if (this.garlands) {
        this.garlands.forEach((garland, index) => {
          garland.material.opacity = 0.42 + Math.sin(elapsed * 1.05 + index * 1.9) * 0.12;
        });
      }
      const breathPhase = elapsed % 6.2;
      let breath;
      if (breathPhase < 1.5) {
        const t = breathPhase / 1.5;
        breath = t * t * (3 - 2 * t);
      } else if (breathPhase < 2.5) {
        breath = 1;
      } else if (breathPhase < 4.1) {
        const t = (breathPhase - 2.5) / 1.6;
        breath = 1 - t * t * (3 - 2 * t);
      } else {
        breath = 0;
      }
      this.starBreath = breath;
      if (this.starRays) {
        this.starRays.rotation.z = elapsed * 0.09;
        this.starRays.scale.setScalar(1 + breath * 0.06);
        this.starRays.children.forEach((ray) => { ray.material.opacity = 0.035 + breath * 0.095; });
      }
      this.star.material.emissiveIntensity = 0.12 + breath * 0.48;
      this.starLight.intensity = 0.35 + breath * 1.55;
      this.colorLights.forEach((light, index) => {
        light.intensity = 2.8 + Math.sin(elapsed * 0.72 + index * 1.5) * 0.55;
      });
    }

    if (this.autoOrbit && !document.querySelector('dialog[open]') && this.lightingState !== 'registrationReaction') {
      const radius = this.camera.position.distanceTo(this.controls.target);
      const angle = Math.atan2(this.camera.position.x, this.camera.position.z) + delta * 0.035;
      this.camera.position.x = Math.sin(angle) * radius;
      this.camera.position.z = Math.cos(angle) * radius;
    }
    this.controls.update();
    this.camera.lookAt(this.controls.target);
    this.composer.render();
  }

  dispose() {
    this.controls?.dispose();
    cancelAnimationFrame(this.animationFrame);
    this.scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
        else object.material.dispose();
      }
    });
    this.renderer.dispose();
  }
}
