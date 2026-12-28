import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ArrowRight, Crosshair, RotateCcw, ShieldCheck, Volume2, VolumeX } from 'lucide-react';

interface FootballGoalGameProps {
  onScoreUnlock: (targetMode: 'login' | 'signup') => void;
  onSkipToForm: (targetMode: 'login' | 'signup') => void;
  onOpenAdminPortal?: () => void;
}

type ShotOutcome = 'idle' | 'flying' | 'goal' | 'saved' | 'wide';

const GOAL_Z = -11;
const GOAL_HALF_W = 3.66;
const GOAL_HEIGHT = 2.44;
const NET_DEPTH = 2.35;
const BALL_RADIUS = 0.21;
const PENALTY_Z = 0;

// Reusable module-scope math objects (zero GC in loop)
const _dummy = new THREE.Object3D();
const _spinAxis = new THREE.Vector3();
const _spinQuat = new THREE.Quaternion();
const _camTarget = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _curLook = new THREE.Vector3(0, 1.35, GOAL_Z);

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

// --- Procedural Web Audio Stadium Sound Engine (Zero external files) ---
class StadiumAudio {
  private ctx: AudioContext | null = null;
  enabled = true;

  private ensure(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playKick() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Leather punch thump
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);

    // Boot snap burst
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.08), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.018));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    const ng = ctx.createGain();
    ng.gain.value = 0.26;
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
  }

  playNetSwish() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.28), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.09));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(750, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.24);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playCrowdGoal() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 1.6;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.linearRampToValueAtTime(980, now + 0.35);
    lp.frequency.exponentialRampToValueAtTime(420, now + dur);
    lp.Q.value = 0.85;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.14);
    gain.gain.setValueAtTime(0.18, now + 0.7);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);

    // Subtle triumphant stadium horn chord
    [261.6, 329.6, 392.0].forEach((freq) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 950;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.032, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      o.connect(flt);
      flt.connect(g);
      g.connect(ctx.destination);
      o.start(now);
      o.stop(now + 0.95);
    });
  }

  playSave() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.15);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }
}

// --- Procedural Canvas Textures ---
function createTurfTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Rich night-stadium emerald mow stripes
  const stripes = 14;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#0c3526' : '#092b1f';
    const y = (i / stripes) * h;
    ctx.fillRect(0, y, w, h / stripes + 1);
  }

  // Subtle organic turf grain
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(34,115,74,0.12)' : 'rgba(3,16,12,0.14)';
    ctx.fillRect(x, y, 2, 5);
  }

  // Subtle spotlight center warmth
  const glow = ctx.createRadialGradient(w / 2, h * 0.42, 40, w / 2, h * 0.42, w * 0.55);
  glow.addColorStop(0, 'rgba(56,189,248,0.10)');
  glow.addColorStop(0.55, 'rgba(16,185,129,0.04)');
  glow.addColorStop(1, 'rgba(2,10,18,0.38)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Crisp regulation chalk lines
  ctx.strokeStyle = 'rgba(241,248,255,0.88)';
  ctx.lineWidth = 7;

  // Goal line
  const goalY = h * 0.28;
  ctx.beginPath();
  ctx.moveTo(w * 0.05, goalY);
  ctx.lineTo(w * 0.95, goalY);
  ctx.stroke();

  // 6-yard box
  ctx.strokeRect(w * 0.30, goalY, w * 0.40, h * 0.16);
  // 18-yard penalty area
  ctx.strokeRect(w * 0.13, goalY, w * 0.74, h * 0.42);
  // Penalty arc D
  ctx.beginPath();
  ctx.arc(w / 2, goalY + h * 0.31, h * 0.165, Math.PI * 0.24, Math.PI * 0.76);
  ctx.stroke();

  // Subtle electric-lime penalty spot ring
  const spotY = goalY + h * 0.31;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(w / 2, spotY, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,255,62,0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w / 2, spotY, 19, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createFootballTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, w, h);

  // Subtle hexagonal stitched seam grid
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.lineWidth = 3;
  const stepX = 86;
  const stepY = 74;
  for (let row = -1; row < h / stepY + 2; row++) {
    for (let col = -1; col < w / stepX + 2; col++) {
      const cx = col * stepX + (row % 2 === 0 ? 0 : stepX / 2);
      const cy = row * stepY;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + Math.PI / 6;
        const px = cx + Math.cos(a) * 38;
        const py = cy + Math.sin(a) * 38;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      if ((row + col) % 3 === 0) {
        ctx.fillStyle = '#071b36';
        ctx.fill();
        ctx.strokeStyle = 'rgba(216,255,62,0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.lineWidth = 3;
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createNetTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(226, 240, 255, 0.72)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size / 2, 0);
  ctx.lineTo(size, size / 2);
  ctx.lineTo(size / 2, size);
  ctx.closePath();
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createBannerTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#041226';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(216,255,62,0.2)';
  ctx.fillRect(0, 0, w, 6);
  ctx.fillRect(0, h - 6, w, 6);

  ctx.font = 'italic 800 54px "Barlow Condensed", Impact, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d8ff3e';
  ctx.fillText('FEATHERSTRIKE', 28, h / 2 + 2);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('·  EST. 2007  ·', 368, h / 2 + 2);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillText('CHAMPIONSHIP ARENA', 608, h / 2 + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function createTargetZoneTexture(
  title: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  const w = 512;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Subtle translucent tinted backing + crisp dashed frame
  ctx.fillStyle = `${accentHex}24`;
  ctx.beginPath();
  ctx.roundRect(14, 14, w - 28, h - 28, 28);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.setLineDash([18, 12]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Minimal reticle icon
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w / 2, 122, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(w / 2, 122, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 900 72px "Barlow Condensed", Impact, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(title, w / 2, 224);

  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillStyle = accentHex;
  ctx.fillText(subtitle, w / 2, 286);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShadowDiscTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

// --- Articulated 3D Goalkeeper Builder ---
function buildGoalkeeper(): {
  group: THREE.Group;
  torso: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();

  const kitMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.58,
    metalness: 0.08,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: 0x071b36,
    roughness: 0.72,
    metalness: 0.05,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: 0xe2f1ff,
    roughness: 0.68,
    metalness: 0.02,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xd8ff3e,
    emissive: 0x3b4d05,
    emissiveIntensity: 0.35,
    roughness: 0.45,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd8a886,
    roughness: 0.62,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.85,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.25,
  });
  disposables.push(kitMat, shortsMat, sockMat, gloveMat, skinMat, hairMat, bootMat);

  // Legs (pivot at hip)
  const legGeo = new THREE.CylinderGeometry(0.11, 0.085, 0.74, 12);
  const bootGeo = new THREE.BoxGeometry(0.17, 0.11, 0.32);
  disposables.push(legGeo, bootGeo);

  const makeLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.86, 0);
    const thigh = new THREE.Mesh(legGeo, sockMat);
    thigh.position.y = -0.37;
    thigh.castShadow = true;
    leg.add(thigh);
    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(0, -0.78, 0.07);
    leg.add(boot);
    return leg;
  };
  const leftLeg = makeLeg(-0.18);
  const rightLeg = makeLeg(0.18);
  group.add(leftLeg, rightLeg);

  // Torso group (pivot at waist)
  const torso = new THREE.Group();
  torso.position.set(0, 0.86, 0);

  const pelvisGeo = new THREE.BoxGeometry(0.52, 0.24, 0.3);
  const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
  pelvis.position.y = 0.06;
  torso.add(pelvis);

  const chestGeo = new THREE.BoxGeometry(0.58, 0.56, 0.3);
  const chest = new THREE.Mesh(chestGeo, kitMat);
  chest.position.y = 0.44;
  chest.castShadow = true;
  torso.add(chest);

  const stripeGeo = new THREE.BoxGeometry(0.6, 0.09, 0.31);
  const stripe = new THREE.Mesh(stripeGeo, sockMat);
  stripe.position.y = 0.46;
  torso.add(stripe);

  // Head + Hair + Lime Headband
  const headGeo = new THREE.SphereGeometry(0.18, 20, 20);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 0.92;
  head.castShadow = true;
  torso.add(head);

  const hairGeo = new THREE.SphereGeometry(0.185, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54);
  const hair = new THREE.Mesh(hairGeo, hairMat);
  hair.position.y = 0.935;
  torso.add(hair);

  const bandGeo = new THREE.TorusGeometry(0.182, 0.022, 8, 24);
  const band = new THREE.Mesh(bandGeo, gloveMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.97;
  torso.add(band);

  disposables.push(pelvisGeo, chestGeo, stripeGeo, headGeo, hairGeo, bandGeo);

  // Articulated Arms + Oversized Electric-Lime Keeper Gloves
  const armGeo = new THREE.CylinderGeometry(0.072, 0.06, 0.58, 10);
  const gloveGeo = new THREE.SphereGeometry(0.115, 12, 12);
  disposables.push(armGeo, gloveGeo);

  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.36, 0.65, 0);
    const mesh = new THREE.Mesh(armGeo, kitMat);
    mesh.position.set(0, -0.26, 0);
    arm.add(mesh);
    const glove = new THREE.Mesh(gloveGeo, gloveMat);
    glove.scale.set(1.05, 1.2, 0.65);
    glove.position.set(0, -0.58, 0.02);
    arm.add(glove);
    arm.rotation.z = side * 0.78;
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torso.add(leftArm, rightArm);

  group.add(torso);
  return { group, torso, leftArm, rightArm, leftLeg, rightLeg, disposables };
}

export function FootballGoalGame({
  onScoreUnlock,
  onSkipToForm,
  onOpenAdminPortal,
}: FootballGoalGameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<StadiumAudio | null>(null);
  if (!audioRef.current) audioRef.current = new StadiumAudio();

  const [sfxOn, setSfxOn] = useState(true);
  const [statusText, setStatusText] = useState(
    'Click a glowing goal corner, drag-flick the ball, or tap a kick button.'
  );
  const [outcome, setOutcome] = useState<ShotOutcome>('idle');
  const [goalsScored, setGoalsScored] = useState(0);
  const [savesCount, setSavesCount] = useState(0);
  const [unlockedMode, setUnlockedMode] = useState<'login' | 'signup' | null>(null);

  const onScoreUnlockRef = useRef(onScoreUnlock);
  onScoreUnlockRef.current = onScoreUnlock;

  // Shared mutable simulation ref (never causes React re-renders inside render loop)
  const simRef = useRef({
    outcome: 'idle' as ShotOutcome,
    intendedMode: null as 'login' | 'signup' | null,
    time: 0,
    ballPos: new THREE.Vector3(0, BALL_RADIUS, PENALTY_Z),
    startX: 0,
    targetX: 0,
    targetY: 1.2,
    curve: 0,
    t: 0,
    duration: 0.62,
    spinRate: 14,
    retVel: new THREE.Vector3(),
    keeperX: 0,
    keeperTargetX: 0,
    keeperDiveAmt: 0,
    keeperDiveTarget: 0,
    keeperDiveY: 0,
    netImpact: null as { x: number; y: number; strength: number; t: number } | null,
    hoverAim: null as { x: number; y: number } | null,
    dragStart: null as { x: number; y: number } | null,
    dragAim: null as { x: number; y: number } | null,
    pointerParallaxX: 0,
    pointerParallaxY: 0,
    shake: 0,
    resetTimer: 0,
    unlockTimer: 0,
    confettiActive: false,
    confettiTime: 0,
  });

  const resetBall = () => {
    const s = simRef.current;
    s.outcome = 'idle';
    s.intendedMode = null;
    s.ballPos.set(0, BALL_RADIUS, PENALTY_Z);
    s.t = 0;
    s.keeperTargetX = 0;
    s.keeperDiveTarget = 0;
    s.netImpact = null;
    s.shake = 0;
    s.resetTimer = 0;
    s.unlockTimer = 0;
    s.confettiActive = false;
    setOutcome('idle');
    setUnlockedMode(null);
    setStatusText('Click a glowing goal corner, drag-flick the ball, or tap a kick button.');
  };

  const launchShot = (goalX: number, goalY: number, curveBias = 0) => {
    const s = simRef.current;
    if (s.outcome !== 'idle') return;
    audioRef.current?.playKick();

    const clampedX = clamp(goalX, -GOAL_HALF_W + 0.35, GOAL_HALF_W - 0.35);
    const clampedY = clamp(goalY, 0.34, GOAL_HEIGHT - 0.28);

    s.outcome = 'flying';
    s.startX = 0;
    s.ballPos.set(0, BALL_RADIUS, PENALTY_Z);
    s.targetX = clampedX;
    s.targetY = clampedY;
    s.curve = curveBias;
    s.t = 0;
    s.duration = 0.62;
    s.spinRate = 16;
    s.netImpact = null;

    // Goalkeeper dives convincingly: saves dead-center shots, barely misses well-placed corners
    const isCenter = Math.abs(clampedX) < 1.05;
    if (isCenter) {
      s.keeperTargetX = clampedX * 0.85;
      s.keeperDiveTarget = clampedX === 0 ? 0 : Math.sign(clampedX) * 0.4;
      s.keeperDiveY = Math.max(0, clampedY - 1.1) * 0.45;
    } else {
      const side = Math.sign(clampedX);
      s.keeperTargetX = side * 1.48;
      s.keeperDiveTarget = side * 0.88;
      s.keeperDiveY = 0.38;
    }

    setOutcome('flying');
    setStatusText('Strike away...');
  };

  useEffect(() => {
    if (audioRef.current) audioRef.current.enabled = sfxOn;
  }, [sfxOn]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const disposables: Array<{ dispose: () => void }> = [];

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030c1c);
    scene.fog = new THREE.FogExp2(0x041226, 0.022);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 120);
    camera.position.set(0, 1.95, 4.35);
    camera.lookAt(_curLook);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Studio environment reflections for aluminum posts & leather sheen
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();
    disposables.push(envTarget);

    // Floodlit Warm/Cool Stadium Lighting Rig
    const hemi = new THREE.HemisphereLight(0x8ec5ff, 0x062018, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4df, 2.1);
    keyLight.position.set(9, 16, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const floodLeft = new THREE.PointLight(0xdbeafe, 65, 36, 1.35);
    floodLeft.position.set(-12, 11, -7);
    scene.add(floodLeft);

    const floodRight = new THREE.PointLight(0xdbeafe, 65, 36, 1.35);
    floodRight.position.set(12, 11, -7);
    scene.add(floodRight);

    const limeRim = new THREE.PointLight(0xd8ff3e, 22, 18, 1.5);
    limeRim.position.set(5, 3.2, GOAL_Z + 1.5);
    scene.add(limeRim);

    const blueRim = new THREE.PointLight(0x38bdf8, 22, 18, 1.5);
    blueRim.position.set(-5, 3.2, GOAL_Z + 1.5);
    scene.add(blueRim);

    // 1. Floodlit Turf Pitch
    const turfTex = createTurfTexture(maxAniso);
    const pitchGeo = new THREE.PlaneGeometry(36, 36);
    const pitchMat = new THREE.MeshStandardMaterial({
      map: turfTex,
      roughness: 0.9,
      metalness: 0.02,
    });
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0, -5);
    pitch.receiveShadow = true;
    scene.add(pitch);
    disposables.push(turfTex, pitchGeo, pitchMat);

    // 2. Curved Stadium Perimeter LED Board + Tiered Bowl + Floodlight Pylons
    const bannerTex = createBannerTexture(maxAniso);
    const bannerGeo = new THREE.CylinderGeometry(16.5, 16.5, 1.15, 48, 1, true, Math.PI * 0.65, Math.PI * 0.7);
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      emissive: 0x0b2545,
      emissiveMap: bannerTex,
      emissiveIntensity: 0.85,
      side: THREE.BackSide,
      roughness: 0.4,
    });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 0.58, -5);
    scene.add(banner);
    disposables.push(bannerTex, bannerGeo, bannerMat);

    const bowlGeo = new THREE.CylinderGeometry(23, 17, 7.5, 42, 1, true, Math.PI * 0.62, Math.PI * 0.76);
    const bowlMat = new THREE.MeshStandardMaterial({
      color: 0x07152b,
      roughness: 0.92,
      side: THREE.BackSide,
    });
    const bowl = new THREE.Mesh(bowlGeo, bowlMat);
    bowl.position.set(0, 4.1, -5);
    scene.add(bowl);
    disposables.push(bowlGeo, bowlMat);

    // Twinkling crowd camera lights & stadium atmosphere dots
    const crowdCount = 240;
    const crowdGeo = new THREE.SphereGeometry(0.095, 6, 6);
    const crowdMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdCount);
    const crowdBase = new Float32Array(crowdCount * 3);
    const crowdPhase = new Float32Array(crowdCount);
    const crowdColor = new THREE.Color();
    for (let i = 0; i < crowdCount; i++) {
      const ang = Math.PI * 0.67 + Math.random() * Math.PI * 0.66;
      const tier = Math.random();
      const rad = 17.6 + tier * 4.8;
      const x = Math.sin(ang) * rad;
      const z = -5 + Math.cos(ang) * rad;
      const y = 1.6 + tier * 5.2;
      crowdBase[i * 3] = x;
      crowdBase[i * 3 + 1] = y;
      crowdBase[i * 3 + 2] = z;
      crowdPhase[i] = Math.random() * Math.PI * 2;
      _dummy.position.set(x, y, z);
      _dummy.scale.setScalar(0.75 + Math.random() * 0.6);
      _dummy.updateMatrix();
      crowd.setMatrixAt(i, _dummy.matrix);
      const pick = Math.random();
      crowdColor.setHex(pick < 0.25 ? 0xd8ff3e : pick < 0.6 ? 0x7dd3fc : 0xfff8dc);
      crowd.setColorAt(i, crowdColor);
    }
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    crowd.computeBoundingSphere();
    scene.add(crowd);
    disposables.push(crowdGeo, crowdMat);

    // 2 Towering Stadium Floodlight Masts behind the goal corners
    const mastMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.35 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xf8fbff });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x9bd7ff,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mastGeo = new THREE.CylinderGeometry(0.18, 0.32, 12.5, 10);
    const headGeo = new THREE.BoxGeometry(2.6, 1.15, 0.35);
    const beamGeo = new THREE.ConeGeometry(5.8, 17, 16, 1, true);
    disposables.push(mastMat, lampMat, beamMat, mastGeo, headGeo, beamGeo);

    [-11.5, 11.5].forEach((mx) => {
      const mast = new THREE.Group();
      mast.position.set(mx, 0, -14.5);
      const pole = new THREE.Mesh(mastGeo, mastMat);
      pole.position.y = 6.25;
      mast.add(pole);
      const head = new THREE.Mesh(headGeo, lampMat);
      head.position.set(0, 12.5, 0.4);
      head.lookAt(0, 0, -4);
      mast.add(head);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(-Math.sign(mx) * 2.9, 6.2, 4.1);
      beam.rotation.z = -Math.sign(mx) * 0.42;
      beam.rotation.x = 0.45;
      mast.add(beam);
      scene.add(mast);
    });

    // 3. Regulation 3D Aluminum Goal Frame & Stanchions
    const postMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      metalness: 0.42,
      roughness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
    });
    const postR = 0.072;
    const vPostGeo = new THREE.CylinderGeometry(postR, postR, GOAL_HEIGHT, 16);
    const hBarGeo = new THREE.CylinderGeometry(postR, postR, GOAL_HALF_W * 2, 16);
    const cornerGeo = new THREE.SphereGeometry(postR * 1.06, 16, 16);
    const stanchionGeo = new THREE.CylinderGeometry(0.035, 0.035, NET_DEPTH, 10);
    const sideBaseGeo = new THREE.CylinderGeometry(0.035, 0.035, NET_DEPTH, 10);
    disposables.push(postMat, vPostGeo, hBarGeo, cornerGeo, stanchionGeo, sideBaseGeo);

    const goalGroup = new THREE.Group();
    goalGroup.position.set(0, 0, GOAL_Z);

    const leftPost = new THREE.Mesh(vPostGeo, postMat);
    leftPost.position.set(-GOAL_HALF_W, GOAL_HEIGHT / 2, 0);
    leftPost.castShadow = true;
    const rightPost = new THREE.Mesh(vPostGeo, postMat);
    rightPost.position.set(GOAL_HALF_W, GOAL_HEIGHT / 2, 0);
    rightPost.castShadow = true;
    const crossBar = new THREE.Mesh(hBarGeo, postMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.set(0, GOAL_HEIGHT, 0);
    crossBar.castShadow = true;
    const cornerL = new THREE.Mesh(cornerGeo, postMat);
    cornerL.position.set(-GOAL_HALF_W, GOAL_HEIGHT, 0);
    const cornerR = new THREE.Mesh(cornerGeo, postMat);
    cornerR.position.set(GOAL_HALF_W, GOAL_HEIGHT, 0);

    // Back steel stanchions
    const topL = new THREE.Mesh(stanchionGeo, postMat);
    topL.rotation.x = Math.PI / 2;
    topL.position.set(-GOAL_HALF_W, GOAL_HEIGHT, -NET_DEPTH / 2);
    const topR = new THREE.Mesh(stanchionGeo, postMat);
    topR.rotation.x = Math.PI / 2;
    topR.position.set(GOAL_HALF_W, GOAL_HEIGHT, -NET_DEPTH / 2);
    const backBar = new THREE.Mesh(hBarGeo, postMat);
    backBar.rotation.z = Math.PI / 2;
    backBar.position.set(0, GOAL_HEIGHT, -NET_DEPTH);
    backBar.scale.set(0.5, 1, 0.5);
    const botL = new THREE.Mesh(sideBaseGeo, postMat);
    botL.rotation.x = Math.PI / 2;
    botL.position.set(-GOAL_HALF_W, 0.03, -NET_DEPTH / 2);
    const botR = new THREE.Mesh(sideBaseGeo, postMat);
    botR.rotation.x = Math.PI / 2;
    botR.position.set(GOAL_HALF_W, 0.03, -NET_DEPTH / 2);

    goalGroup.add(leftPost, rightPost, crossBar, cornerL, cornerR, topL, topR, backBar, botL, botR);

    // Dynamic Rippling Back Net Mesh
    const netTex = createNetTexture();
    netTex.repeat.set(16, 6);
    const backNetGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_HEIGHT, 24, 12);
    const backNetBasePos = Float32Array.from(backNetGeo.attributes.position.array as Float32Array);
    const netMat = new THREE.MeshBasicMaterial({
      map: netTex,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const backNet = new THREE.Mesh(backNetGeo, netMat);
    backNet.position.set(0, GOAL_HEIGHT / 2, -NET_DEPTH);

    const sideNetTex = createNetTexture();
    sideNetTex.repeat.set(6, 6);
    const sideNetMat = new THREE.MeshBasicMaterial({
      map: sideNetTex,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const sideNetGeo = new THREE.PlaneGeometry(NET_DEPTH, GOAL_HEIGHT, 6, 8);
    const leftNet = new THREE.Mesh(sideNetGeo, sideNetMat);
    leftNet.rotation.y = Math.PI / 2;
    leftNet.position.set(-GOAL_HALF_W, GOAL_HEIGHT / 2, -NET_DEPTH / 2);
    const rightNet = new THREE.Mesh(sideNetGeo, sideNetMat);
    rightNet.rotation.y = -Math.PI / 2;
    rightNet.position.set(GOAL_HALF_W, GOAL_HEIGHT / 2, -NET_DEPTH / 2);

    const roofNetGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, NET_DEPTH, 12, 4);
    const roofNet = new THREE.Mesh(roofNetGeo, netMat);
    roofNet.rotation.x = Math.PI / 2;
    roofNet.position.set(0, GOAL_HEIGHT, -NET_DEPTH / 2);

    goalGroup.add(backNet, leftNet, rightNet, roofNet);
    disposables.push(netTex, sideNetTex, backNetGeo, sideNetGeo, roofNetGeo, netMat, sideNetMat);

    // Diegetic 3D Goal Corner Target Zones (SIGN IN left / SIGN UP right)
    const signInTex = createTargetZoneTexture('SIGN IN', 'LEFT CORNER', '#38bdf8');
    const signUpTex = createTargetZoneTexture('SIGN UP', 'RIGHT CORNER', '#d8ff3e');
    const targetGeo = new THREE.PlaneGeometry(2.15, 1.62);
    const leftTargetMat = new THREE.MeshBasicMaterial({
      map: signInTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const rightTargetMat = new THREE.MeshBasicMaterial({
      map: signUpTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const leftTarget = new THREE.Mesh(targetGeo, leftTargetMat);
    leftTarget.position.set(-2.22, 1.24, -0.45);
    const rightTarget = new THREE.Mesh(targetGeo, rightTargetMat);
    rightTarget.position.set(2.22, 1.24, -0.45);
    goalGroup.add(leftTarget, rightTarget);
    disposables.push(signInTex, signUpTex, targetGeo, leftTargetMat, rightTargetMat);

    // Invisible raycast plane sitting right on goal face for pinpoint click aiming
    const hitPlaneGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2 + 1.2, GOAL_HEIGHT + 0.8);
    const hitPlaneMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitPlane = new THREE.Mesh(hitPlaneGeo, hitPlaneMat);
    hitPlane.position.set(0, GOAL_HEIGHT / 2, 0.05);
    goalGroup.add(hitPlane);
    disposables.push(hitPlaneGeo, hitPlaneMat);

    scene.add(goalGroup);

    // 4. Articulated 3D Goalkeeper
    const keeper = buildGoalkeeper();
    keeper.group.position.set(0, 0, GOAL_Z + 0.55);
    scene.add(keeper.group);
    disposables.push(...keeper.disposables);

    // 5. Authentic Stitched 3D Match Football + Contact Shadow + Aim Curve Arc
    const ballTex = createFootballTexture(maxAniso);
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 36, 36);
    const ballMat = new THREE.MeshPhysicalMaterial({
      map: ballTex,
      roughness: 0.38,
      metalness: 0.04,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    });
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.position.set(0, BALL_RADIUS, PENALTY_Z);
    ballMesh.castShadow = true;
    scene.add(ballMesh);
    disposables.push(ballTex, ballGeo, ballMat);

    const shadowTex = createShadowDiscTexture();
    const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const ballShadow = new THREE.Mesh(shadowGeo, shadowMat);
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.set(0, 0.015, PENALTY_Z);
    scene.add(ballShadow);
    disposables.push(shadowTex, shadowGeo, shadowMat);

    // Glowing 3D Aim Arc Line
    const arcSegments = 28;
    const arcPositions = new Float32Array((arcSegments + 1) * 3);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
    const arcMat = new THREE.LineBasicMaterial({
      color: 0xd8ff3e,
      transparent: true,
      opacity: 0.8,
    });
    const arcLine = new THREE.Line(arcGeo, arcMat);
    arcLine.visible = false;
    scene.add(arcLine);
    disposables.push(arcGeo, arcMat);

    // Live 3D Ball Flight Trail
    const trailLen = 18;
    const trailPositions = new Float32Array(trailLen * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xd8ff3e,
      transparent: true,
      opacity: 0.72,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.visible = false;
    scene.add(trailLine);
    disposables.push(trailGeo, trailMat);

    // 6. 3D Goal Celebration Confetti (90 instanced tumbling ribbons)
    const confettiCount = 90;
    const confettiGeo = new THREE.BoxGeometry(0.09, 0.02, 0.19);
    const confettiMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const confetti = new THREE.InstancedMesh(confettiGeo, confettiMat, confettiCount);
    confetti.visible = false;
    confetti.frustumCulled = false;
    const cfVel = new Float32Array(confettiCount * 3);
    const cfPos = new Float32Array(confettiCount * 3);
    const cfCol = new THREE.Color();
    for (let i = 0; i < confettiCount; i++) {
      cfCol.setHex(i % 3 === 0 ? 0xd8ff3e : i % 3 === 1 ? 0x38bdf8 : 0xffffff);
      confetti.setColorAt(i, cfCol);
    }
    if (confetti.instanceColor) confetti.instanceColor.needsUpdate = true;
    scene.add(confetti);
    disposables.push(confettiGeo, confettiMat);

    const triggerConfetti = (ox: number, oy: number, oz: number) => {
      for (let i = 0; i < confettiCount; i++) {
        cfPos[i * 3] = ox;
        cfPos[i * 3 + 1] = oy;
        cfPos[i * 3 + 2] = oz;
        cfVel[i * 3] = (Math.random() - 0.5) * 8.5;
        cfVel[i * 3 + 1] = 2.5 + Math.random() * 6.5;
        cfVel[i * 3 + 2] = 1.5 + Math.random() * 6.0;
      }
      simRef.current.confettiActive = true;
      simRef.current.confettiTime = 0;
      confetti.visible = true;
    };

    // Raycaster for pinpoint 3D goal aiming
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const getGoalAimFromPointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(hitPlane, false);
      if (!hits.length) return null;
      const pt = hits[0].point;
      return {
        x: clamp(pt.x, -GOAL_HALF_W + 0.3, GOAL_HALF_W - 0.3),
        y: clamp(pt.y, 0.25, GOAL_HEIGHT - 0.2),
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      const s = simRef.current;
      if (s.outcome !== 'idle') return;
      s.dragStart = { x: e.clientX, y: e.clientY };
      s.dragAim = null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const s = simRef.current;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        s.pointerParallaxX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        s.pointerParallaxY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      }
      if (s.outcome !== 'idle') return;
      if (s.dragStart) {
        const dx = e.clientX - s.dragStart.x;
        const dy = s.dragStart.y - e.clientY;
        if (Math.hypot(dx, dy) > 18 && dy > 8) {
          s.dragAim = {
            x: clamp((dx / Math.max(rect.width * 0.26, 120)) * (GOAL_HALF_W - 0.35), -GOAL_HALF_W + 0.35, GOAL_HALF_W - 0.35),
            y: clamp(0.6 + (dy / Math.max(rect.height * 0.48, 160)) * (GOAL_HEIGHT - 0.65), 0.35, GOAL_HEIGHT - 0.28),
          };
          return;
        }
      }
      s.hoverAim = getGoalAimFromPointer(e.clientX, e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      const s = simRef.current;
      if (s.outcome !== 'idle') {
        s.dragStart = null;
        s.dragAim = null;
        return;
      }
      if (s.dragStart && s.dragAim) {
        const { x, y } = s.dragAim;
        s.dragStart = null;
        s.dragAim = null;
        launchShot(x, y, Math.sign(x) * 0.72);
        return;
      }
      s.dragStart = null;
      s.dragAim = null;
      const aim = getGoalAimFromPointer(e.clientX, e.clientY);
      if (aim) {
        launchShot(aim.x, aim.y, Math.sign(aim.x) * 0.55);
      }
    };

    const onPointerLeave = () => {
      simRef.current.hoverAim = null;
      simRef.current.dragStart = null;
      simRef.current.dragAim = null;
      simRef.current.pointerParallaxX = 0;
      simRef.current.pointerParallaxY = 0;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    // Pre-compile shaders for instant smoothness on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const s = simRef.current;
      s.time += dt;

      // Smoothly update simulation physics
      if (s.outcome === 'idle') {
        s.keeperX = Math.sin(s.time * 1.45) * 0.55;
        s.keeperDiveAmt = THREE.MathUtils.damp(s.keeperDiveAmt, 0, 6, dt);
        s.keeperDiveY = THREE.MathUtils.damp(s.keeperDiveY, 0, 6, dt);
        s.ballPos.set(0, BALL_RADIUS, PENALTY_Z);
        trailLine.visible = false;
        ballMesh.rotation.y += dt * 0.35;
      } else if (s.outcome === 'flying') {
        s.t += dt / s.duration;
        const p = Math.min(1, s.t);
        const ease = 1 - Math.pow(1 - p, 1.7);
        const curveOffset = Math.sin(Math.PI * p) * s.curve * 1.15;
        const arcLift = Math.sin(Math.PI * p) * 0.65;

        const bx = s.startX + (s.targetX - s.startX) * ease + curveOffset;
        const bz = PENALTY_Z + (GOAL_Z - PENALTY_Z) * ease;
        const by = BALL_RADIUS + (s.targetY - BALL_RADIUS) * ease + arcLift;
        s.ballPos.set(bx, by, bz);

        // Rotate leather ball with realistic spin quaternion
        _spinAxis.set(-1, s.curve * 0.5, -s.curve * 0.3).normalize();
        _spinQuat.setFromAxisAngle(_spinAxis, dt * s.spinRate);
        ballMesh.quaternion.premultiply(_spinQuat);

        // Trail ribbon
        trailLine.visible = true;
        for (let i = 0; i < trailLen; i++) {
          const tp = Math.max(0, p - i * 0.018);
          const te = 1 - Math.pow(1 - tp, 1.7);
          const tco = Math.sin(Math.PI * tp) * s.curve * 1.15;
          const tl = Math.sin(Math.PI * tp) * 0.65;
          trailPositions[i * 3] = s.startX + (s.targetX - s.startX) * te + tco;
          trailPositions[i * 3 + 1] = BALL_RADIUS + (s.targetY - BALL_RADIUS) * te + tl;
          trailPositions[i * 3 + 2] = PENALTY_Z + (GOAL_Z - PENALTY_Z) * te;
        }
        trailGeo.attributes.position.needsUpdate = true;

        // Keeper timed lunge dive
        s.keeperX = THREE.MathUtils.damp(s.keeperX, s.keeperTargetX, 7.5, dt);
        s.keeperDiveAmt = THREE.MathUtils.damp(s.keeperDiveAmt, s.keeperDiveTarget, 8.2, dt);

        if (p >= 1) {
          const hitLeft = s.targetX <= -1.05 && s.targetX >= -GOAL_HALF_W + 0.1;
          const hitRight = s.targetX >= 1.05 && s.targetX <= GOAL_HALF_W - 0.1;
          const validH = s.targetY >= 0.25 && s.targetY <= GOAL_HEIGHT - 0.12;

          if ((hitLeft || hitRight) && validH) {
            const mode: 'login' | 'signup' = hitLeft ? 'login' : 'signup';
            s.outcome = 'goal';
            s.intendedMode = mode;
            s.unlockTimer = 1.25;
            s.shake = 0.24;
            s.netImpact = { x: s.targetX, y: s.targetY, strength: 1, t: 0 };
            s.ballPos.set(s.targetX, s.targetY, GOAL_Z - NET_DEPTH + 0.35);
            trailMat.color.setHex(hitLeft ? 0x38bdf8 : 0xd8ff3e);
            audioRef.current?.playNetSwish();
            audioRef.current?.playCrowdGoal();
            triggerConfetti(s.targetX, s.targetY, GOAL_Z - 0.6);
            setOutcome('goal');
            setGoalsScored((n) => n + 1);
            setUnlockedMode(mode);
            setStatusText(
              mode === 'signup'
                ? 'GOAL! Opening Sign Up Vault...'
                : 'GOAL! Opening Sign In Vault...'
            );
          } else if (Math.abs(s.targetX) < 1.05 && validH) {
            s.outcome = 'saved';
            s.resetTimer = 1.25;
            s.shake = 0.16;
            s.retVel.set((Math.random() > 0.5 ? 1 : -1) * 3.8, 3.2, 6.2);
            audioRef.current?.playSave();
            setOutcome('saved');
            setSavesCount((n) => n + 1);
            setStatusText('Saved! Aim for the left (Sign In) or right (Sign Up) corner.');
          } else {
            s.outcome = 'wide';
            s.resetTimer = 1.1;
            setOutcome('wide');
            setStatusText('Missed! Aim cleanly inside the corner targets.');
          }
        }
      } else if (s.outcome === 'saved') {
        s.ballPos.addScaledVector(s.retVel, dt);
        s.retVel.y -= 9.8 * dt;
        if (s.ballPos.y < BALL_RADIUS) {
          s.ballPos.y = BALL_RADIUS;
          s.retVel.y = Math.abs(s.retVel.y) * 0.52;
        }
        ballMesh.rotation.x += dt * 9;
        trailLine.visible = false;
        s.resetTimer -= dt;
        if (s.resetTimer <= 0) resetBall();
      } else if (s.outcome === 'wide') {
        s.resetTimer -= dt;
        if (s.resetTimer <= 0) resetBall();
      } else if (s.outcome === 'goal') {
        s.unlockTimer -= dt;
        if (s.unlockTimer <= 0 && s.intendedMode) {
          const target = s.intendedMode;
          s.intendedMode = null;
          onScoreUnlockRef.current(target);
        }
      }

      // Sync ball & ground shadow
      ballMesh.position.copy(s.ballPos);
      ballShadow.position.set(s.ballPos.x, 0.015, s.ballPos.z);
      const heightRatio = Math.max(0.32, 1 - s.ballPos.y / 3.8);
      ballShadow.scale.setScalar(heightRatio);
      shadowMat.opacity = 0.72 * heightRatio;

      // Sync articulated goalkeeper pose
      keeper.group.position.x = s.keeperX;
      keeper.group.position.y = s.keeperDiveY * Math.abs(s.keeperDiveAmt) + (s.outcome === 'idle' ? Math.abs(Math.sin(s.time * 3.1)) * 0.05 : 0);
      keeper.torso.rotation.z = -s.keeperDiveAmt * 1.15;
      keeper.leftLeg.rotation.z = -s.keeperDiveAmt * 0.5;
      keeper.rightLeg.rotation.z = -s.keeperDiveAmt * 0.5;
      keeper.leftArm.rotation.z = -0.8 - s.keeperDiveAmt * 0.9;
      keeper.rightArm.rotation.z = 0.8 - s.keeperDiveAmt * 0.9;

      // Highlight glowing goal target frames on hover/aim
      const activeAim = s.dragAim || s.hoverAim;
      const hoverLeft = activeAim !== null && activeAim.x < -1.0;
      const hoverRight = activeAim !== null && activeAim.x > 1.0;
      leftTargetMat.opacity = THREE.MathUtils.damp(
        leftTargetMat.opacity,
        hoverLeft ? 1 : 0.72 + Math.sin(s.time * 3.2) * 0.08,
        10,
        dt
      );
      rightTargetMat.opacity = THREE.MathUtils.damp(
        rightTargetMat.opacity,
        hoverRight ? 1 : 0.72 + Math.sin(s.time * 3.2 + 1) * 0.08,
        10,
        dt
      );

      // Show smooth 3D trajectory preview curve when aiming
      if (s.outcome === 'idle' && activeAim) {
        arcLine.visible = true;
        const curveB = Math.sign(activeAim.x) * 0.55;
        arcMat.color.setHex(activeAim.x > 1.0 ? 0xd8ff3e : activeAim.x < -1.0 ? 0x38bdf8 : 0xffffff);
        for (let i = 0; i <= arcSegments; i++) {
          const tp = i / arcSegments;
          const te = 1 - Math.pow(1 - tp, 1.7);
          arcPositions[i * 3] = activeAim.x * te + Math.sin(Math.PI * tp) * curveB * 1.15;
          arcPositions[i * 3 + 1] = BALL_RADIUS + (activeAim.y - BALL_RADIUS) * te + Math.sin(Math.PI * tp) * 0.65;
          arcPositions[i * 3 + 2] = PENALTY_Z + (GOAL_Z - PENALTY_Z) * te;
        }
        arcGeo.attributes.position.needsUpdate = true;
      } else {
        arcLine.visible = false;
      }

      // Dynamic 3D rippling cloth net wave deformation
      if (s.netImpact && s.netImpact.strength > 0.01) {
        s.netImpact.t += dt;
        s.netImpact.strength = Math.max(0, s.netImpact.strength - dt * 0.85);
        const arr = backNetGeo.attributes.position.array as Float32Array;
        const cx = s.netImpact.x;
        const cy = s.netImpact.y - GOAL_HEIGHT / 2;
        for (let i = 0; i < arr.length; i += 3) {
          const bx = backNetBasePos[i];
          const by = backNetBasePos[i + 1];
          const dist = Math.hypot(bx - cx, by - cy);
          const falloff = Math.max(0, 1 - dist / 2.9);
          const ripple = Math.sin(s.netImpact.t * 22 - dist * 2.8) * 0.45 * falloff * s.netImpact.strength;
          arr[i + 2] = backNetBasePos[i + 2] - ripple - falloff * 0.55 * s.netImpact.strength;
        }
        backNetGeo.attributes.position.needsUpdate = true;
      }

      // Twinkle stadium crowd lights (intensify on goal celebration!)
      const celebBoost = s.outcome === 'goal' ? 5.5 : 1.0;
      for (let i = 0; i < crowdCount; i++) {
        const pulse = 0.72 + Math.sin(s.time * (2.2 * celebBoost) + crowdPhase[i]) * 0.35;
        _dummy.position.set(crowdBase[i * 3], crowdBase[i * 3 + 1], crowdBase[i * 3 + 2]);
        _dummy.scale.setScalar(pulse * (s.outcome === 'goal' ? 1.45 : 1.0));
        _dummy.updateMatrix();
        crowd.setMatrixAt(i, _dummy.matrix);
      }
      crowd.instanceMatrix.needsUpdate = true;

      // Update 3D confetti celebration ribbons
      if (s.confettiActive) {
        s.confettiTime += dt;
        for (let i = 0; i < confettiCount; i++) {
          cfPos[i * 3] += cfVel[i * 3] * dt;
          cfPos[i * 3 + 1] += cfVel[i * 3 + 1] * dt;
          cfPos[i * 3 + 2] += cfVel[i * 3 + 2] * dt;
          cfVel[i * 3 + 1] -= 9.5 * dt;
          _dummy.position.set(cfPos[i * 3], Math.max(0.04, cfPos[i * 3 + 1]), cfPos[i * 3 + 2]);
          _dummy.rotation.set(s.confettiTime * 5 + i, s.confettiTime * 3.5 + i * 0.4, 0);
          _dummy.scale.setScalar(Math.max(0.01, 1 - s.confettiTime * 0.55));
          _dummy.updateMatrix();
          confetti.setMatrixAt(i, _dummy.matrix);
        }
        confetti.instanceMatrix.needsUpdate = true;
        if (s.confettiTime > 1.8) {
          confetti.visible = false;
          s.confettiActive = false;
        }
      }

      // Dynamic Broadcast Follow Camera
      if (s.outcome === 'idle') {
        _camTarget.set(
          s.pointerParallaxX * 0.65 + Math.sin(s.time * 0.5) * 0.14,
          1.92 - s.pointerParallaxY * 0.12,
          4.35
        );
        _camLook.set(s.pointerParallaxX * 0.45, 1.32, GOAL_Z);
      } else {
        _camTarget.set(s.ballPos.x * 0.42, 1.85 + Math.min(0.65, s.ballPos.y * 0.25), Math.max(1.3, 4.1 + s.ballPos.z * 0.22));
        _camLook.set(s.ballPos.x * 0.72, Math.max(0.85, s.ballPos.y * 0.78), GOAL_Z);
      }

      if (s.shake > 0.005) {
        _camTarget.x += (Math.random() - 0.5) * s.shake;
        _camTarget.y += (Math.random() - 0.5) * s.shake;
        s.shake = Math.max(0, s.shake - dt * 0.9);
      }

      camera.position.lerp(_camTarget, 1 - Math.exp(-5.5 * dt));
      _curLook.lerp(_camLook, 1 - Math.exp(-6.5 * dt));
      camera.lookAt(_curLook);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 py-5 sm:px-6 lg:px-10">
      {/* Top Minimal Brand Row */}
      <div className="mx-auto w-full max-w-6xl flex items-center justify-between gap-4">
        <div>
          <p className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase tracking-wide text-academy-lime leading-none">
            Featherstrike
          </p>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-sky-200/75 mt-0.5">
            Badminton Academy · Est. 2007
          </p>
        </div>

        {onOpenAdminPortal && (
          <button
            type="button"
            onClick={onOpenAdminPortal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#051a36] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-academy-lime hover:text-academy-lime cursor-pointer whitespace-nowrap"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin Portal
          </button>
        )}
      </div>

      {/* Main Floodlit 3D Penalty Shootout Arena */}
      <div className="mx-auto w-full max-w-5xl flex-1 flex flex-col justify-center py-4 sm:py-6 space-y-4">
        <div className="text-center space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-academy-lime">
            3D Penalty Entry · Score Past the Keeper
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold italic uppercase leading-[0.95] text-white text-balance">
            Strike the Corner to{' '}
            <span className="text-sky-300">Sign In</span> or{' '}
            <span className="text-academy-lime">Sign Up</span>
          </h1>
          <p className="text-xs sm:text-sm text-sky-100/80 max-w-xl mx-auto">
            {statusText}
          </p>
        </div>

        {/* Full 3D WebGL Stadium Viewport (no backdrop-filter over canvas) */}
        <div className="relative w-full h-[380px] sm:h-[460px] lg:h-[510px] rounded-2xl border border-white/15 bg-[#030c1c] shadow-[0_28px_80px_rgba(2,12,28,0.85)] overflow-hidden select-none touch-none">
          <div
            ref={mountRef}
            className="h-full w-full cursor-crosshair"
            aria-label="3D penalty kick shootout stadium: shoot left corner to Sign In, right corner to Sign Up"
          />

          {/* Compact Scoreboard HUD */}
          <div className="pointer-events-none absolute top-3.5 left-4 flex items-center gap-3 rounded-lg bg-[#030e1f]/85 border border-white/12 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-sky-100 tabular-nums">
            <span>
              Goals <span className="text-academy-lime">{goalsScored}</span>
            </span>
            <span aria-hidden="true" className="text-white/25">
              /
            </span>
            <span>
              Saved <span className="text-amber-300">{savesCount}</span>
            </span>
          </div>

          {/* Stadium Sound & Reset Controls */}
          <div className="absolute top-3.5 right-4 flex items-center gap-1.5">
            {outcome !== 'idle' && (
              <button
                type="button"
                onClick={resetBall}
                className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-[#030e1f]/88 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:border-academy-lime hover:text-academy-lime cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => setSfxOn((v) => !v)}
              aria-label={sfxOn ? 'Mute stadium sound effects' : 'Unmute stadium sound effects'}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-[#030e1f]/88 text-sky-100 transition-colors hover:border-academy-lime hover:text-academy-lime cursor-pointer"
            >
              {sfxOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          </div>

          {/* Goal Celebration Overlay Banner */}
          {unlockedMode && (
            <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
              <div
                className={`rounded-xl border px-6 py-2.5 font-display text-2xl font-extrabold italic uppercase tracking-wider shadow-2xl ${
                  unlockedMode === 'signup'
                    ? 'border-academy-lime bg-[#030e1f]/95 text-academy-lime'
                    : 'border-sky-400 bg-[#030e1f]/95 text-sky-300'
                }`}
              >
                {unlockedMode === 'signup' ? 'Goal! Sign Up Unlocked' : 'Goal! Sign In Unlocked'}
              </div>
            </div>
          )}
        </div>

        {/* One-Tap Kick Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            disabled={outcome !== 'idle'}
            onClick={() => launchShot(-2.25, 1.38, -0.78)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-sky-400/60 bg-sky-500/20 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-sky-400 hover:text-academy-navy disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Crosshair className="h-4 w-4" />
            Shoot Left · Sign In
          </button>

          <button
            type="button"
            disabled={outcome !== 'idle'}
            onClick={() => launchShot(2.25, 1.38, 0.78)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-academy-lime px-6 py-3 text-sm font-bold text-academy-navy transition-colors hover:bg-lime-300 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Crosshair className="h-4 w-4" />
            Shoot Right · Sign Up
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-sky-200/75">
          <button
            type="button"
            onClick={() => onSkipToForm('login')}
            className="inline-flex items-center gap-1 hover:text-sky-300 underline underline-offset-4 transition-colors cursor-pointer"
          >
            Skip to Sign In
            <ArrowRight className="h-3 w-3" />
          </button>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <button
            type="button"
            onClick={() => onSkipToForm('signup')}
            className="inline-flex items-center gap-1 hover:text-academy-lime underline underline-offset-4 transition-colors cursor-pointer"
          >
            Skip to Sign Up
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      <p className="text-center text-[11px] text-sky-200/50">
        Real-time 3D stadium · Aim, drag-flick, or tap to strike
      </p>
    </div>
  );
}
