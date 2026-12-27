import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Crosshair, RotateCcw, ShieldCheck } from 'lucide-react';

interface FootballGoalGameProps {
  onScoreUnlock: (targetMode: 'login' | 'signup') => void;
  onSkipToForm: (targetMode: 'login' | 'signup') => void;
  onOpenAdminPortal?: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface NetImpact {
  x: number;
  y: number;
  strength: number;
}

type ShotOutcome = 'idle' | 'flying' | 'goal' | 'saved' | 'wide';

interface BallState {
  x: number; // normalized -1..1 horizontally across arena width
  y: number; // normalized 0 (spot) -> 1 (goal line)
  z: number; // height 0 (ground) -> 1.1 (above crossbar)
  startX: number;
  targetX: number;
  targetZ: number;
  curve: number;
  t: number; // 0..1 flight progress
  duration: number;
  spin: number;
  vxReturn: number;
  vyReturn: number;
  vzReturn: number;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export function FootballGoalGame({
  onScoreUnlock,
  onSkipToForm,
  onOpenAdminPortal,
}: FootballGoalGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [statusText, setStatusText] = useState(
    'Drag the ball or click a goal corner to kick and enter!'
  );
  const [outcome, setOutcome] = useState<ShotOutcome>('idle');
  const [goalsScored, setGoalsScored] = useState(0);
  const [savesCount, setSavesCount] = useState(0);
  const [unlockedMode, setUnlockedMode] = useState<'login' | 'signup' | null>(null);

  // Refs for smooth 60fps animation loop without React re-render overhead
  const stateRef = useRef({
    outcome: 'idle' as ShotOutcome,
    intendedMode: null as 'login' | 'signup' | null,
    keeperX: 0, // -0.35..0.35
    keeperDiveX: 0,
    keeperTargetX: 0,
    keeperDiveZ: 0.28,
    hoverAimX: null as number | null,
    hoverAimZ: null as number | null,
    dragStart: null as { x: number; y: number } | null,
    dragCurrent: null as { x: number; y: number } | null,
    particles: [] as Particle[],
    netImpact: null as NetImpact | null,
    flashAlpha: 0,
    resetTimer: 0,
    unlockTimer: 0,
    time: 0,
    ball: {
      x: 0,
      y: 0,
      z: 0,
      startX: 0,
      targetX: 0,
      targetZ: 0.45,
      curve: 0,
      t: 0,
      duration: 0.66,
      spin: 0,
      vxReturn: 0,
      vyReturn: 0,
      vzReturn: 0,
    } as BallState,
  });

  const onScoreUnlockRef = useRef(onScoreUnlock);
  onScoreUnlockRef.current = onScoreUnlock;

  const spawnBurst = (cx: number, cy: number, color: string, count = 42) => {
    const arr: Particle[] = [];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 90 + Math.random() * 290;
      arr.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.65,
        size: 2.5 + Math.random() * 4.5,
        color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? color : '#38bdf8',
      });
    }
    stateRef.current.particles.push(...arr);
  };

  const resetBall = () => {
    const s = stateRef.current;
    s.outcome = 'idle';
    s.intendedMode = null;
    s.keeperDiveX = s.keeperX;
    s.keeperTargetX = 0;
    s.keeperDiveZ = 0.28;
    s.netImpact = null;
    s.resetTimer = 0;
    s.unlockTimer = 0;
    s.ball = {
      x: 0,
      y: 0,
      z: 0,
      startX: 0,
      targetX: 0,
      targetZ: 0.45,
      curve: 0,
      t: 0,
      duration: 0.66,
      spin: 0,
      vxReturn: 0,
      vyReturn: 0,
      vzReturn: 0,
    };
    setOutcome('idle');
    setUnlockedMode(null);
    setStatusText('Drag the ball or click a goal corner to kick and enter!');
  };

  const launchShot = (targetX: number, targetZ: number, curveBias = 0) => {
    const s = stateRef.current;
    if (s.outcome !== 'idle') return;

    const clampedX = clamp(targetX, -0.92, 0.92);
    const clampedZ = clamp(targetZ, 0.14, 0.92);

    s.outcome = 'flying';
    s.ball.startX = 0;
    s.ball.x = 0;
    s.ball.y = 0;
    s.ball.z = 0;
    s.ball.targetX = clampedX;
    s.ball.targetZ = clampedZ;
    s.ball.curve = curveBias;
    s.ball.t = 0;
    s.ball.duration = 0.62;
    s.ball.spin = 0;
    s.netImpact = null;

    // Decide keeper's reaction (gives player realistic, rewarding saves if shooting center)
    const isCenter = Math.abs(clampedX) < 0.24;
    if (isCenter) {
      s.keeperTargetX = clampedX * 0.88;
      s.keeperDiveZ = clamp(clampedZ * 0.85, 0.2, 0.62);
    } else {
      // Keeper dives slightly delayed/shorter toward corner shots so well-aimed shots score cleanly
      const diveSide = Math.sign(clampedX);
      s.keeperTargetX = diveSide * 0.28;
      s.keeperDiveZ = 0.34;
    }

    setOutcome('flying');
    setStatusText('Shot away...');
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 800;
    let height = 460;
    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(300, Math.floor(rect.width));
      height = Math.max(320, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // 3D-to-2D projection helpers for the arena
    const getGoalMetrics = () => {
      const gW = Math.min(width * 0.68, 560);
      const gH = Math.min(height * 0.42, 225);
      const gLeft = (width - gW) / 2;
      const gTop = Math.max(38, height * 0.13);
      const spotX = width / 2;
      const spotY = height * 0.84;
      return { gW, gH, gLeft, gRight: gLeft + gW, gTop, gBottom: gTop + gH, spotX, spotY };
    };

    const projectBall = (bx: number, by: number, bz: number) => {
      const m = getGoalMetrics();
      const depthScale = 1 - by * 0.56;
      const px = m.spotX + bx * (m.gW * 0.56) * (0.45 + by * 0.55);
      const groundY = m.spotY + (m.gBottom - m.spotY) * by;
      const py = groundY - bz * m.gH * (0.92 + (1 - by) * 0.1);
      const r = 24 * depthScale;
      return { px, py, groundY, r, depthScale };
    };

    const drawFootball = (x: number, y: number, r: number, spin: number, isGlow = false) => {
      ctx.save();
      ctx.translate(x, y);

      if (isGlow) {
        const aura = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.1);
        aura.addColorStop(0, 'rgba(216, 255, 62, 0.35)');
        aura.addColorStop(1, 'rgba(216, 255, 62, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Clip sphere
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();

      // Base leather sphere shading
      const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.34, r * 0.1, 0, 0, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.68, '#d9e6f2');
      grad.addColorStop(1, '#334e68');
      ctx.fillStyle = grad;
      ctx.fillRect(-r, -r, r * 2, r * 2);

      // Rotating classic hexagonal/pentagon panels
      ctx.save();
      ctx.rotate(spin);
      ctx.fillStyle = '#071b36';
      ctx.strokeStyle = 'rgba(216, 255, 62, 0.4)';
      ctx.lineWidth = Math.max(0.8, r * 0.05);

      const drawPoly = (ox: number, oy: number, pr: number, sides = 5) => {
        ctx.beginPath();
        for (let i = 0; i < sides; i++) {
          const a = (Math.PI * 2 * i) / sides - Math.PI / 2;
          const vx = ox + Math.cos(a) * pr;
          const vy = oy + Math.sin(a) * pr;
          if (i === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      };

      drawPoly(0, 0, r * 0.34, 5);
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
        drawPoly(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, r * 0.25, 5);
      }
      ctx.restore();

      // Specular rim highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(-r * 0.14, -r * 0.14, r * 0.86, Math.PI * 1.1, Math.PI * 1.75);
      ctx.stroke();
      ctx.restore();
    };

    const drawKeeper = (kx: number, diveZ: number, m: ReturnType<typeof getGoalMetrics>, leaning: number) => {
      const centerPx = m.spotX + kx * (m.gW * 0.46);
      const baseFootY = m.gBottom + 2;
      const bodyH = m.gH * 0.56;
      const torsoLean = clamp(leaning * 0.55, -0.58, 0.58);

      ctx.save();
      ctx.translate(centerPx, baseFootY - diveZ * 20);

      // Soft ground shadow
      ctx.fillStyle = 'rgba(2, 8, 22, 0.55)';
      ctx.beginPath();
      ctx.ellipse(0, diveZ * 20 + 2, bodyH * 0.26, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(torsoLean);

      // Legs
      ctx.strokeStyle = '#e2f1ff';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-7, -bodyH * 0.36);
      ctx.lineTo(-13, 0);
      ctx.moveTo(7, -bodyH * 0.36);
      ctx.lineTo(13, 0);
      ctx.stroke();

      // Jersey torso (electric navy/cyan keeper kit)
      const kitGrad = ctx.createLinearGradient(0, -bodyH * 0.82, 0, -bodyH * 0.32);
      kitGrad.addColorStop(0, '#0ea5e9');
      kitGrad.addColorStop(1, '#083358');
      ctx.fillStyle = kitGrad;
      ctx.beginPath();
      ctx.roundRect(-15, -bodyH * 0.8, 30, bodyH * 0.46, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Arms & electric-lime gloves
      const armReach = bodyH * 0.52;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(-14, -bodyH * 0.7);
      ctx.lineTo(-14 - armReach * 0.78, -bodyH * 0.84 - diveZ * 10);
      ctx.moveTo(14, -bodyH * 0.7);
      ctx.lineTo(14 + armReach * 0.78, -bodyH * 0.84 - diveZ * 10);
      ctx.stroke();

      ctx.fillStyle = '#d8ff3e';
      ctx.beginPath();
      ctx.arc(-14 - armReach * 0.78, -bodyH * 0.84 - diveZ * 10, 6.2, 0, Math.PI * 2);
      ctx.arc(14 + armReach * 0.78, -bodyH * 0.84 - diveZ * 10, 6.2, 0, Math.PI * 2);
      ctx.fill();

      // Head
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, -bodyH * 0.96, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#072244';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Visor / Athletic headband
      ctx.fillStyle = '#d8ff3e';
      ctx.fillRect(-10, -bodyH * 1.01, 20, 4);

      ctx.restore();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const s = stateRef.current;
      s.time += dt;

      const m = getGoalMetrics();

      // --- Physics & state updates ---
      if (s.outcome === 'idle') {
        s.keeperX = Math.sin(s.time * 1.55) * 0.14;
        s.keeperDiveX = s.keeperX;
        s.keeperDiveZ = 0.08 + Math.sin(s.time * 3.1) * 0.04;
      } else if (s.outcome === 'flying') {
        s.ball.t += dt / s.ball.duration;
        const t = Math.min(1, s.ball.t);
        const ease = 1 - Math.pow(1 - t, 1.8);
        const curveOffset = Math.sin(Math.PI * t) * s.ball.curve * 0.25;

        s.ball.x = s.ball.startX + (s.ball.targetX - s.ball.startX) * ease + curveOffset;
        s.ball.y = ease;
        // Parabolic lift so ball arcs gracefully into the goal height
        const arcBoost = Math.sin(Math.PI * t) * 0.18;
        s.ball.z = s.ball.targetZ * ease + arcBoost;
        s.ball.spin += dt * 16;

        // Keeper dives toward target
        s.keeperDiveX += (s.keeperTargetX - s.keeperDiveX) * Math.min(1, dt * 6.5);
        s.keeperX = s.keeperDiveX;

        if (t >= 1) {
          const hitLeftCorner = s.ball.targetX <= -0.24 && s.ball.targetX >= -0.92;
          const hitRightCorner = s.ball.targetX >= 0.24 && s.ball.targetX <= 0.92;
          const validHeight = s.ball.targetZ >= 0.12 && s.ball.targetZ <= 0.92;

          if ((hitLeftCorner || hitRightCorner) && validHeight) {
            // GOAL!
            const mode: 'login' | 'signup' = hitLeftCorner ? 'login' : 'signup';
            s.outcome = 'goal';
            s.intendedMode = mode;
            s.unlockTimer = 1.05;
            s.flashAlpha = 0.85;
            const proj = projectBall(s.ball.x, 1, s.ball.targetZ);
            s.netImpact = { x: proj.px, y: proj.py, strength: 1 };
            spawnBurst(proj.px, proj.py, mode === 'signup' ? '#d8ff3e' : '#38bdf8', 48);
            setOutcome('goal');
            setGoalsScored((n) => n + 1);
            setUnlockedMode(mode);
            setStatusText(
              mode === 'signup'
                ? 'GOAL! Opening Sign Up Vault...'
                : 'GOAL! Opening Sign In Vault...'
            );
          } else if (Math.abs(s.ball.targetX) < 0.24 && validHeight) {
            // Keeper SAVE!
            s.outcome = 'saved';
            s.resetTimer = 1.15;
            s.ball.vxReturn = (Math.random() > 0.5 ? 1 : -1) * 0.65;
            s.ball.vyReturn = -1.2;
            s.ball.vzReturn = 0.55;
            const proj = projectBall(s.ball.x, 1, s.ball.targetZ);
            spawnBurst(proj.px, proj.py, '#f59e0b', 22);
            setOutcome('saved');
            setSavesCount((n) => n + 1);
            setStatusText('Saved! Aim for the left (Sign In) or right (Sign Up) corner.');
          } else {
            s.outcome = 'wide';
            s.resetTimer = 1.05;
            setOutcome('wide');
            setStatusText('Off target! Aim inside the glowing goal corners.');
          }
        }
      } else if (s.outcome === 'saved') {
        s.ball.x += s.ball.vxReturn * dt;
        s.ball.y = Math.max(0.15, s.ball.y + s.ball.vyReturn * dt * 0.5);
        s.ball.z = Math.max(0, s.ball.z + s.ball.vzReturn * dt);
        s.ball.vzReturn -= 1.8 * dt;
        s.ball.spin -= dt * 10;
        s.resetTimer -= dt;
        if (s.resetTimer <= 0) resetBall();
      } else if (s.outcome === 'wide') {
        s.resetTimer -= dt;
        if (s.resetTimer <= 0) resetBall();
      } else if (s.outcome === 'goal') {
        if (s.netImpact) {
          s.netImpact.strength = Math.max(0, s.netImpact.strength - dt * 1.4);
        }
        s.flashAlpha = Math.max(0, s.flashAlpha - dt * 1.6);
        s.unlockTimer -= dt;
        if (s.unlockTimer <= 0 && s.intendedMode) {
          const target = s.intendedMode;
          s.intendedMode = null;
          onScoreUnlockRef.current(target);
        }
      }

      // Particles update
      s.particles = s.particles.filter((p) => {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 380 * dt;
        return p.life < p.maxLife;
      });

      // --- Clear & Render Transparent Neon Stadium Arena ---
      ctx.clearRect(0, 0, width, height);

      // Subtle overhead floodlight beams fading into the starry background
      const beam = ctx.createRadialGradient(width / 2, -20, 20, width / 2, m.gTop + 40, width * 0.55);
      beam.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      beam.addColorStop(0.55, 'rgba(6, 40, 74, 0.14)');
      beam.addColorStop(1, 'rgba(3, 6, 22, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(0, 0, width, height);

      // Perspective Pitch Floor (deep translucent navy with crisp luminous turf grid)
      const pitchTopY = m.gBottom;
      const pitchGrad = ctx.createLinearGradient(0, pitchTopY, 0, height);
      pitchGrad.addColorStop(0, 'rgba(7, 38, 74, 0.65)');
      pitchGrad.addColorStop(0.5, 'rgba(5, 26, 54, 0.72)');
      pitchGrad.addColorStop(1, 'rgba(3, 14, 32, 0.85)');
      ctx.fillStyle = pitchGrad;
      ctx.beginPath();
      ctx.moveTo(m.gLeft - m.gW * 0.18, pitchTopY);
      ctx.lineTo(m.gRight + m.gW * 0.18, pitchTopY);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      // Perspective pitch lines
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i <= 6; i++) {
        const ratio = i / 6;
        const topX = m.gLeft - m.gW * 0.12 + ratio * (m.gW * 1.24);
        const botX = -width * 0.08 + ratio * (width * 1.16);
        ctx.beginPath();
        ctx.moveTo(topX, pitchTopY);
        ctx.lineTo(botX, height);
        ctx.stroke();
      }
      for (let j = 1; j <= 4; j++) {
        const f = Math.pow(j / 4, 1.35);
        const ly = pitchTopY + f * (height - pitchTopY);
        ctx.strokeStyle = j === 1 ? 'rgba(216, 255, 62, 0.25)' : 'rgba(186, 230, 253, 0.12)';
        ctx.beginPath();
        ctx.moveTo(0, ly);
        ctx.lineTo(width, ly);
        ctx.stroke();
      }

      // Goal Line & Penalty Box glowing strip
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(m.gLeft - 24, m.gBottom);
      ctx.lineTo(m.gRight + 24, m.gBottom);
      ctx.stroke();

      // Penalty Spot
      ctx.fillStyle = 'rgba(216, 255, 62, 0.8)';
      ctx.beginPath();
      ctx.ellipse(m.spotX, m.spotY + 4, 12, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // --- Goal Back Interior & Animated Rippling Net ---
      const netDepth = Math.min(34, m.gH * 0.16);
      const backLeft = m.gLeft + netDepth;
      const backRight = m.gRight - netDepth;
      const backTop = m.gTop + netDepth * 0.55;
      const backBottom = m.gBottom - netDepth * 0.35;

      // Subtle inner glow
      const goalFill = ctx.createLinearGradient(0, m.gTop, 0, m.gBottom);
      goalFill.addColorStop(0, 'rgba(3, 18, 42, 0.72)');
      goalFill.addColorStop(1, 'rgba(8, 38, 72, 0.45)');
      ctx.fillStyle = goalFill;
      ctx.fillRect(m.gLeft, m.gTop, m.gW, m.gH);

      // Net mesh with dynamic ripple bulge on impact
      const cols = 16;
      const rows = 8;
      const distort = (px: number, py: number) => {
        if (!s.netImpact || s.netImpact.strength <= 0.01) return { x: px, y: py };
        const dx = px - s.netImpact.x;
        const dy = py - s.netImpact.y;
        const dist = Math.hypot(dx, dy);
        const radius = 110;
        if (dist > radius) return { x: px, y: py };
        const push =
          Math.cos((dist / radius) * (Math.PI / 2)) *
          22 *
          s.netImpact.strength *
          Math.sin(s.time * 28);
        return { x: px + (dx / (dist + 1)) * push * 0.35, y: py + push * 0.55 };
      };

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        ctx.beginPath();
        for (let j = 0; j <= rows; j++) {
          const v = j / rows;
          const pt = distort(backLeft + u * (backRight - backLeft), backTop + v * (backBottom - backTop));
          if (j === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      }
      for (let j = 0; j <= rows; j++) {
        const v = j / rows;
        ctx.beginPath();
        for (let i = 0; i <= cols; i++) {
          const u = i / cols;
          const pt = distort(backLeft + u * (backRight - backLeft), backTop + v * (backBottom - backTop));
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      }

      // Target Zones Inside Goal Corners: LEFT = SIGN IN, RIGHT = SIGN UP
      const drawTargetZone = (
        cx: number,
        cy: number,
        rw: number,
        rh: number,
        label: string,
        sub: string,
        color: string,
        isHovered: boolean
      ) => {
        ctx.save();
        ctx.fillStyle = isHovered ? `${color}38` : `${color}18`;
        ctx.strokeStyle = isHovered ? color : `${color}99`;
        ctx.lineWidth = isHovered ? 3 : 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.roundRect(cx - rw / 2, cy - rh / 2, rw, rh, 14);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);

        // Crosshair ring
        const pulse = 1 + Math.sin(s.time * 4) * 0.08;
        ctx.strokeStyle = isHovered ? '#ffffff' : `${color}cc`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy - 8, 12 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy - 8, 3, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 18px "Barlow Condensed", Impact, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, cx, cy + 19);

        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillStyle = color;
        ctx.fillText(sub, cx, cy + 35);
        ctx.restore();
      };

      const zoneW = clamp(m.gW * 0.31, 88, 168);
      const zoneH = clamp(m.gH * 0.68, 92, 134);
      const leftZoneX = m.gLeft + zoneW * 0.56 + 6;
      const rightZoneX = m.gRight - zoneW * 0.56 - 6;
      const zoneY = m.gTop + m.gH * 0.48;

      const hoverLeft = s.hoverAimX !== null && s.hoverAimX < -0.22;
      const hoverRight = s.hoverAimX !== null && s.hoverAimX > 0.22;

      drawTargetZone(leftZoneX, zoneY, zoneW, zoneH, 'SIGN IN', 'LEFT CORNER', '#38bdf8', hoverLeft);
      drawTargetZone(rightZoneX, zoneY, zoneW, zoneH, 'SIGN UP', 'RIGHT CORNER', '#d8ff3e', hoverRight);

      // Goalkeeper in front of goal interior
      drawKeeper(s.keeperX, s.keeperDiveZ, m, s.keeperDiveX - s.keeperX * 0.2);

      // 3D Goal Frame (Crisp Metallic Posts + Crossbar)
      ctx.save();
      ctx.shadowColor = 'rgba(186, 230, 253, 0.55)';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(m.gLeft, m.gBottom);
      ctx.lineTo(m.gLeft, m.gTop);
      ctx.lineTo(m.gRight, m.gTop);
      ctx.lineTo(m.gRight, m.gBottom);
      ctx.stroke();
      ctx.restore();

      // Aiming preview curve line when dragging or hovering while idle
      if (s.outcome === 'idle') {
        let previewX: number | null = null;
        let previewZ: number | null = null;
        if (s.dragStart && s.dragCurrent) {
          const dx = s.dragCurrent.x - s.dragStart.x;
          const dy = s.dragStart.y - s.dragCurrent.y;
          previewX = clamp(dx / (m.gW * 0.45), -0.92, 0.92);
          previewZ = clamp(0.32 + dy / (m.gH * 1.1), 0.16, 0.88);
        } else if (s.hoverAimX !== null && s.hoverAimZ !== null) {
          previewX = s.hoverAimX;
          previewZ = s.hoverAimZ;
        }

        if (previewX !== null && previewZ !== null) {
          const targetProj = projectBall(previewX, 1, previewZ);
          ctx.save();
          ctx.strokeStyle = previewX >= 0.24 ? 'rgba(216, 255, 62, 0.85)' : previewX <= -0.24 ? 'rgba(56, 189, 248, 0.85)' : 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(m.spotX, m.spotY);
          const ctrlX = (m.spotX + targetProj.px) / 2 + previewX * 26;
          const ctrlY = Math.min(m.spotY, targetProj.py) - 24;
          ctx.quadraticCurveTo(ctrlX, ctrlY, targetProj.px, targetProj.py);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.beginPath();
          ctx.arc(targetProj.px, targetProj.py, 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw Ball Shadow & 3D Football
      const ballProj = projectBall(s.ball.x, s.ball.y, s.ball.z);
      ctx.fillStyle = `rgba(2, 8, 22, ${0.55 * ballProj.depthScale})`;
      ctx.beginPath();
      ctx.ellipse(ballProj.px, ballProj.groundY + 5, ballProj.r * 0.92, ballProj.r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      drawFootball(
        ballProj.px,
        ballProj.py,
        ballProj.r,
        s.ball.spin + (s.outcome === 'idle' ? Math.sin(s.time * 1.4) * 0.08 : 0),
        s.outcome === 'idle'
      );

      // Draw Confetti / Spark Particles
      for (const p of s.particles) {
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Celebration Goal Flash Overlay
      if (s.flashAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, s.flashAlpha * 1.3);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'italic 900 72px "Barlow Condensed", Impact, sans-serif';
        ctx.fillStyle = s.intendedMode === 'login' ? '#38bdf8' : '#d8ff3e';
        ctx.shadowColor = s.intendedMode === 'login' ? '#0ea5e9' : '#a3e635';
        ctx.shadowBlur = 28;
        ctx.fillText('GOAL!', width / 2, m.gTop + m.gH * 0.52);
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Pointer helpers mapped cleanly onto arena coordinates
  const toNormAim = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, z: 0.45, inPitch: false };
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const gW = Math.min(rect.width * 0.68, 560);
    const gH = Math.min(rect.height * 0.42, 225);
    const gLeft = (rect.width - gW) / 2;
    const gTop = Math.max(38, rect.height * 0.13);

    const nx = clamp((px - rect.width / 2) / (gW * 0.5), -0.95, 0.95);
    const nz = clamp(1 - (py - gTop) / gH, 0.12, 0.92);
    const inGoalArea = px >= gLeft - 40 && px <= gLeft + gW + 40 && py >= gTop - 25 && py <= gTop + gH + 35;
    return { x: nx, z: nz, inPitch: inGoalArea };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (s.outcome !== 'idle') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    s.dragStart = { x: px, y: py };
    s.dragCurrent = { x: px, y: py };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (s.outcome !== 'idle') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (s.dragStart) {
      s.dragCurrent = { x: px, y: py };
      return;
    }

    const aim = toNormAim(e.clientX, e.clientY);
    if (aim.inPitch) {
      s.hoverAimX = aim.x;
      s.hoverAimZ = aim.z;
    } else {
      s.hoverAimX = null;
      s.hoverAimZ = null;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (s.outcome !== 'idle') {
      s.dragStart = null;
      s.dragCurrent = null;
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (s.dragStart) {
      const dx = px - s.dragStart.x;
      const dy = s.dragStart.y - py;
      const dist = Math.hypot(dx, dy);
      s.dragStart = null;
      s.dragCurrent = null;

      if (dist > 28 && dy > 16) {
        // Real drag-flick kick!
        const gW = Math.min(rect.width * 0.68, 560);
        const gH = Math.min(rect.height * 0.42, 225);
        const targetX = clamp(dx / (gW * 0.42), -0.9, 0.9);
        const targetZ = clamp(0.28 + dy / (gH * 1.15), 0.16, 0.88);
        launchShot(targetX, targetZ, Math.sign(targetX) * 0.45);
        return;
      }
    }

    // Simple click/tap inside the goal post kicks right there!
    const aim = toNormAim(e.clientX, e.clientY);
    if (aim.inPitch) {
      launchShot(aim.x, aim.z, Math.sign(aim.x) * 0.35);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 py-5 sm:px-6 lg:px-10">
      {/* Top Minimal Brand Row */}
      <div className="mx-auto w-full max-w-6xl flex items-center justify-between gap-4">
        <div>
          <p className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase tracking-wide text-academy-lime leading-none drop-shadow-[0_0_20px_rgba(216,255,62,0.35)]">
            Featherstrike
          </p>
          <p className="font-mono text-[10px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-sky-200/80 mt-0.5">
            Badminton Academy · Est. 2007
          </p>
        </div>

        {onOpenAdminPortal && (
          <button
            type="button"
            onClick={onOpenAdminPortal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-[#051a36]/80 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-sm transition hover:border-academy-lime hover:bg-academy-lime hover:text-academy-navy cursor-pointer whitespace-nowrap"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin Portal
          </button>
        )}
      </div>

      {/* Main Interactive Penalty Kick Arena */}
      <div className="mx-auto w-full max-w-5xl flex-1 flex flex-col justify-center py-4 sm:py-6 space-y-4">
        <div className="text-center space-y-1.5 animate-fs-enter">
          <p className="font-mono text-[11px] sm:text-xs font-bold uppercase tracking-[0.24em] text-academy-lime">
            Penalty Kick Entry · Hit the Corner to Unlock
          </p>
          <h1 className="font-display text-4xl sm:text-6xl font-extrabold italic uppercase leading-[0.92] text-white drop-shadow-[0_4px_24px_rgba(2,132,199,0.32)] text-balance">
            Score a Goal to{' '}
            <span className="text-sky-300">Sign In</span> or{' '}
            <span className="text-academy-lime">Sign Up</span>
          </h1>
          <p className="text-xs sm:text-sm text-sky-100/85 max-w-xl mx-auto">
            {statusText}
          </p>
        </div>

        {/* Interactive 3D Stadium Canvas */}
        <div
          ref={containerRef}
          className="relative w-full h-[360px] sm:h-[440px] lg:h-[470px] rounded-3xl border border-white/15 bg-gradient-to-b from-[#041428]/55 via-[#030e20]/35 to-[#020a18]/65 shadow-[0_24px_90px_rgba(2,132,199,0.24)] backdrop-blur-[2px] overflow-hidden select-none touch-none"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-academy-lime/60 to-transparent"
          />

          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              stateRef.current.hoverAimX = null;
              stateRef.current.hoverAimZ = null;
              stateRef.current.dragStart = null;
              stateRef.current.dragCurrent = null;
            }}
            className="block h-full w-full cursor-crosshair"
            aria-label="Interactive penalty kick game: aim and kick the football into the left corner to Sign In or the right corner to Sign Up"
          />

          {/* Compact Scoreboard Corner Readout */}
          <div className="pointer-events-none absolute top-3.5 left-4 flex items-center gap-3 font-mono text-[11px] font-bold uppercase tracking-wider text-sky-200/85 tabular-nums">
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

          {outcome !== 'idle' && (
            <button
              type="button"
              onClick={resetBall}
              className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-lg border border-white/20 bg-[#041428]/85 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:border-academy-lime hover:text-academy-lime cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}

          {unlockedMode && (
            <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center px-4">
              <div
                className={`rounded-xl border px-5 py-2 font-display text-xl font-extrabold uppercase tracking-wider shadow-2xl ${
                  unlockedMode === 'signup'
                    ? 'border-academy-lime bg-[#041428]/95 text-academy-lime'
                    : 'border-sky-400 bg-[#041428]/95 text-sky-300'
                }`}
              >
                {unlockedMode === 'signup' ? 'Sign Up Unlocked!' : 'Sign In Unlocked!'}
              </div>
            </div>
          )}
        </div>

        {/* One-Tap Kick Controls + Quiet Accessibility Skip */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            disabled={outcome !== 'idle'}
            onClick={() => launchShot(-0.66, 0.56, -0.45)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-sky-400/55 bg-sky-500/20 px-6 py-3 text-sm font-extrabold uppercase tracking-wide text-white shadow-[0_0_24px_rgba(56,189,248,0.2)] transition hover:bg-sky-400 hover:text-academy-navy disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Crosshair className="h-4 w-4" />
            Shoot Left · Sign In
          </button>

          <button
            type="button"
            disabled={outcome !== 'idle'}
            onClick={() => launchShot(0.66, 0.56, 0.45)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-academy-lime px-6 py-3 text-sm font-extrabold uppercase tracking-wide text-academy-navy shadow-[0_0_28px_rgba(216,255,62,0.25)] transition hover:bg-lime-300 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Crosshair className="h-4 w-4" />
            Shoot Right · Sign Up
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-sky-200/75">
          <button
            type="button"
            onClick={() => onSkipToForm('login')}
            className="inline-flex items-center gap-1 hover:text-sky-300 underline underline-offset-4 transition cursor-pointer"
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
            className="inline-flex items-center gap-1 hover:text-academy-lime underline underline-offset-4 transition cursor-pointer"
          >
            Skip to Sign Up
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Subtle Bottom Hint */}
      <p className="text-center text-[11px] text-sky-200/55">
        Aim past the goalkeeper into the left or right corner · Touch, drag, or tap a button to shoot
      </p>
    </div>
  );
}
