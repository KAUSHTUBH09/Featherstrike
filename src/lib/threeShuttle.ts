import * as THREE from 'three';

function makeGasGiantTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bands = [
    '#2a1d44',
    '#4f3b6e',
    '#a36c4f',
    '#d99a5b',
    '#f3d5a5',
    '#c78652',
    '#6a4870',
    '#e4bd8a',
    '#9a6252',
    '#3c2a5a',
    '#22183b',
  ];

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bands.forEach((color, idx) => {
    grad.addColorStop(idx / (bands.length - 1), color);
  });
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle horizontal atmospheric turbulence stripes
  for (let i = 0; i < 48; i++) {
    const y = Math.random() * canvas.height;
    const h = 2 + Math.random() * 8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,214,0.1)' : 'rgba(25,18,52,0.14)';
    ctx.fillRect(0, y, canvas.width, h);
  }

  // Great storm oval
  const stormGrad = ctx.createRadialGradient(310, 148, 4, 310, 148, 30);
  stormGrad.addColorStop(0, 'rgba(254,215,170,0.65)');
  stormGrad.addColorStop(0.55, 'rgba(194,65,12,0.35)');
  stormGrad.addColorStop(1, 'rgba(194,65,12,0)');
  ctx.fillStyle = stormGrad;
  ctx.beginPath();
  ctx.ellipse(310, 148, 36, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeIcePlanetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.22, '#1e3a8a');
  grad.addColorStop(0.48, '#0284c7');
  grad.addColorStop(0.65, '#38bdf8');
  grad.addColorStop(0.82, '#1d4ed8');
  grad.addColorStop(1, '#0c1a3a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Swirling cloud ribbons
  for (let i = 0; i < 36; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const w = 50 + Math.random() * 140;
    const h = 4 + Math.random() * 12;
    ctx.fillStyle = 'rgba(224,242,254,0.16)';
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h * 0.5, (Math.random() - 0.5) * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeMoonTexture(base: string, crater: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 42; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const r = 3 + Math.random() * 14;
    ctx.fillStyle = crater;
    ctx.globalAlpha = 0.25 + Math.random() * 0.35;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  grad.addColorStop(0, 'rgba(147,197,253,0)');
  grad.addColorStop(0.14, 'rgba(196,181,253,0.45)');
  grad.addColorStop(0.32, 'rgba(254,243,199,0.72)');
  grad.addColorStop(0.48, 'rgba(254,243,199,0.12)');
  grad.addColorStop(0.6, 'rgba(226,232,240,0.68)');
  grad.addColorStop(0.82, 'rgba(147,197,253,0.38)');
  grad.addColorStop(1, 'rgba(129,140,248,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFeatherTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.75, '#eef6ff');
  grad.addColorStop(1, '#dbeafe');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle feather barb diagonal grain
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1.2;
  for (let y = 0; y < canvas.height; y += 8) {
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, y);
    ctx.lineTo(0, y - 14);
    ctx.moveTo(canvas.width / 2, y);
    ctx.lineTo(canvas.width, y - 14);
    ctx.stroke();
  }

  // Central rachis spine
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, 0);
  ctx.lineTo(canvas.width / 2, canvas.height);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a high-detail composite 3D tournament badminton shuttlecock
 * (>20 parts: cork lathe dome, gold/lime collar ring, 16 quills, 16 feathers,
 * 2 woven string bands, plus rotating energy showcase halo).
 */
export function buildShuttlecockHero(): {
  group: THREE.Group;
  haloRing: THREE.Mesh;
  innerRing: THREE.Mesh;
} {
  const group = new THREE.Group();

  // 1. Cork dome base via LatheGeometry
  const corkPoints: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const angle = t * (Math.PI * 0.5);
    const radius = Math.sin(angle) * 0.42;
    const y = -0.35 - Math.cos(angle) * 0.42;
    corkPoints.push(new THREE.Vector2(radius, y));
  }
  corkPoints.push(new THREE.Vector2(0.42, 0.02));
  const corkGeo = new THREE.LatheGeometry(corkPoints, 32);
  const corkMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.78,
    metalness: 0.02,
  });
  const cork = new THREE.Mesh(corkGeo, corkMat);
  group.add(cork);

  // 2. Metallic signature collar band (volt-lime / gold trim)
  const collarGeo = new THREE.CylinderGeometry(0.435, 0.435, 0.14, 32);
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xd8ff3e,
    roughness: 0.24,
    metalness: 0.88,
    emissive: 0x3f6212,
    emissiveIntensity: 0.25,
  });
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.position.y = -0.02;
  group.add(collar);

  // Secondary dark navy trim ring right below collar
  const trimGeo = new THREE.CylinderGeometry(0.438, 0.438, 0.055, 32);
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0a6fd1,
    roughness: 0.3,
    metalness: 0.8,
  });
  const trim = new THREE.Mesh(trimGeo, trimMat);
  trim.position.y = -0.11;
  group.add(trim);

  // 3. 16 radial feathers + quill shafts forming authentic cone
  const featherCount = 16;
  const featherTex = makeFeatherTexture();
  const featherMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: featherTex,
    roughness: 0.55,
    metalness: 0.02,
    sheen: 0.65,
    sheenRoughness: 0.45,
    side: THREE.DoubleSide,
  });
  const quillMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.4,
    metalness: 0.15,
  });

  // Rounded feather vane silhouette
  const featherShape = new THREE.Shape();
  featherShape.moveTo(-0.04, 0);
  featherShape.quadraticCurveTo(-0.18, 0.42, -0.15, 0.88);
  featherShape.quadraticCurveTo(0, 1.04, 0.15, 0.88);
  featherShape.quadraticCurveTo(0.18, 0.42, 0.04, 0);
  featherShape.closePath();

  const featherGeo = new THREE.ShapeGeometry(featherShape, 10);
  const quillGeo = new THREE.CylinderGeometry(0.015, 0.022, 1.15, 8);

  const flareAngle = 0.36; // authentic badminton skirt angle (~21 deg)
  for (let i = 0; i < featherCount; i++) {
    const theta = (i / featherCount) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.y = theta;

    const quill = new THREE.Mesh(quillGeo, quillMat);
    quill.position.set(0.38, 0.02, 0);
    quill.rotation.z = -flareAngle;
    quill.translateY(0.54);
    pivot.add(quill);

    const vane = new THREE.Mesh(featherGeo, featherMat);
    vane.position.set(0.38, 0.02, 0);
    vane.rotation.z = -flareAngle;
    vane.rotation.y = Math.PI * 0.5 + 0.24; // slight realistic overlap fan
    vane.translateY(0.62);
    pivot.add(vane);

    group.add(pivot);
  }

  // 4. Two woven string rings binding the quill skirt
  const stringMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.42,
    metalness: 0.2,
  });
  const lowerString = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.018, 8, 36), stringMat);
  lowerString.rotation.x = Math.PI / 2;
  lowerString.position.y = 0.48;
  group.add(lowerString);

  const upperString = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.018, 8, 36), stringMat);
  upperString.rotation.x = Math.PI / 2;
  upperString.position.y = 0.86;
  group.add(upperString);

  // 5. Commercial 3D product ad showcase rings orbiting around shuttlecock
  const haloRingGeo = new THREE.TorusGeometry(1.72, 0.018, 12, 72);
  const haloRingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.75,
    metalness: 0.9,
    roughness: 0.2,
    transparent: true,
    opacity: 0.75,
  });
  const haloRing = new THREE.Mesh(haloRingGeo, haloRingMat);
  haloRing.rotation.x = Math.PI * 0.42;
  haloRing.position.y = 0.4;
  group.add(haloRing);

  const innerRingGeo = new THREE.TorusGeometry(1.38, 0.012, 10, 64);
  const innerRingMat = new THREE.MeshStandardMaterial({
    color: 0xd8ff3e,
    emissive: 0xd8ff3e,
    emissiveIntensity: 0.65,
    metalness: 0.9,
    roughness: 0.15,
    transparent: true,
    opacity: 0.65,
  });
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.rotation.x = -Math.PI * 0.36;
  innerRing.rotation.y = Math.PI * 0.18;
  innerRing.position.y = 0.4;
  group.add(innerRing);

  group.scale.setScalar(1.05);
  return { group, haloRing, innerRing };
}

export function buildRingedPlanet(): THREE.Group {
  const group = new THREE.Group();
  const planetGeo = new THREE.SphereGeometry(3.2, 48, 36);
  const planetMat = new THREE.MeshStandardMaterial({
    map: makeGasGiantTexture(),
    roughness: 0.85,
    metalness: 0.05,
  });
  const sphere = new THREE.Mesh(planetGeo, planetMat);
  group.add(sphere);

  // Tilted radial rings with proper ring UVs
  const ringGeo = new THREE.RingGeometry(4.1, 7.2, 72);
  const pos = ringGeo.attributes.position;
  const uv = ringGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const radius = Math.hypot(x, y);
    const t = (radius - 4.1) / (7.2 - 4.1);
    uv.setXY(i, t, 0.5);
  }
  const ringMat = new THREE.MeshStandardMaterial({
    map: makeRingTexture(),
    transparent: true,
    opacity: 0.9,
    roughness: 0.7,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI * 0.43;
  ring.rotation.y = -0.25;
  group.add(ring);

  group.rotation.z = 0.24;
  return group;
}

export function buildIcePlanet(): THREE.Group {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(2.1, 40, 32);
  const mat = new THREE.MeshStandardMaterial({
    map: makeIcePlanetTexture(),
    roughness: 0.48,
    metalness: 0.12,
  });
  const sphere = new THREE.Mesh(geo, mat);
  group.add(sphere);

  // Subtle glowing atmospheric rim shell
  const atmoGeo = new THREE.SphereGeometry(2.26, 36, 28);
  const atmoMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.16,
    side: THREE.BackSide,
    depthWrite: false,
  });
  group.add(new THREE.Mesh(atmoGeo, atmoMat));
  return group;
}

export function buildMoon(radius: number, baseColor: string, craterColor: string): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 32, 24);
  const mat = new THREE.MeshStandardMaterial({
    map: makeMoonTexture(baseColor, craterColor),
    roughness: 0.92,
    metalness: 0.04,
  });
  return new THREE.Mesh(geo, mat);
}
