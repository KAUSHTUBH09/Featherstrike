import { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  r: number;
  speedX: number;
  speedY: number;
  baseAlpha: number;
  twinkleSpeed: number;
  phase: number;
  color: string;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
}

const STAR_COLORS = ['#ffffff', '#e0f2fe', '#c7d2fe', '#fef3c7', '#bae6fd'];

function createStars(width: number, height: number): Star[] {
  const area = width * height;
  const count = Math.min(260, Math.max(120, Math.floor(area / 6200)));
  const stars: Star[] = [];

  for (let i = 0; i < count; i++) {
    const layer = i % 3; // 0 = far, 1 = mid, 2 = near
    const r = layer === 0 ? 0.6 + Math.random() * 0.55 : layer === 1 ? 1.0 + Math.random() * 0.75 : 1.5 + Math.random() * 1.1;
    const speedBase = layer === 0 ? 0.04 : layer === 1 ? 0.09 : 0.16;
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r,
      speedX: speedBase * (0.7 + Math.random() * 0.6),
      speedY: speedBase * 0.25 * (0.5 + Math.random() * 0.7),
      baseAlpha: layer === 0 ? 0.45 + Math.random() * 0.35 : layer === 1 ? 0.65 + Math.random() * 0.3 : 0.8 + Math.random() * 0.2,
      twinkleSpeed: 0.008 + Math.random() * 0.022,
      phase: Math.random() * Math.PI * 2,
      color: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)],
    });
  }
  return stars;
}

export function SpaceBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let stars: Star[] = [];
    let meteors: ShootingStar[] = [];
    let frameId = 0;
    let tick = 0;
    let nextMeteorAt = 160;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = createStars(width, height);
    };

    const drawStaticFrame = () => {
      ctx.clearRect(0, 0, width, height);
      for (const s of stars) {
        ctx.globalAlpha = s.baseAlpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const spawnMeteor = () => {
      const startX = Math.random() * width * 0.7;
      const startY = Math.random() * height * 0.4;
      const speed = 7 + Math.random() * 5;
      meteors.push({
        x: startX,
        y: startY,
        vx: speed,
        vy: speed * (0.38 + Math.random() * 0.22),
        length: 80 + Math.random() * 75,
        life: 0,
        maxLife: 48 + Math.random() * 24,
      });
    };

    const render = () => {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      // Draw drifting & twinkling stars
      for (const s of stars) {
        s.x -= s.speedX;
        s.y += s.speedY;
        if (s.x < -4) s.x = width + 4;
        if (s.y > height + 4) s.y = -4;

        const twinkle = 0.68 + 0.32 * Math.sin(tick * s.twinkleSpeed + s.phase);
        const alpha = Math.max(0.15, Math.min(1, s.baseAlpha * twinkle));

        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();

        // Subtle soft halo on brighter near stars
        if (s.r > 2.0 && alpha > 0.78) {
          ctx.globalAlpha = alpha * 0.22;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Spawn & animate occasional shooting stars
      if (tick >= nextMeteorAt) {
        spawnMeteor();
        nextMeteorAt = tick + 240 + Math.floor(Math.random() * 260);
      }

      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.x += m.vx;
        m.y += m.vy;
        m.life += 1;

        const progress = m.life / m.maxLife;
        const opacity = progress < 0.2 ? progress / 0.2 : Math.max(0, 1 - (progress - 0.2) / 0.8);
        const mag = Math.hypot(m.vx, m.vy) || 1;
        const tailX = m.x - (m.vx / mag) * m.length;
        const tailY = m.y - (m.vy / mag) * m.length;

        const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
        grad.addColorStop(0, `rgba(255, 255, 255, ${opacity})`);
        grad.addColorStop(0.35, `rgba(186, 230, 253, ${opacity * 0.6})`);
        grad.addColorStop(1, 'rgba(186, 230, 253, 0)');

        ctx.globalAlpha = 1;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 1.8, 0, Math.PI * 2);
        ctx.fill();

        if (m.life >= m.maxLife || m.x > width + 180 || m.y > height + 180) {
          meteors.splice(i, 1);
        }
      }

      ctx.globalAlpha = 1;
      frameId = window.requestAnimationFrame(render);
    };

    resize();
    if (prefersReducedMotion) {
      drawStaticFrame();
    } else {
      frameId = window.requestAnimationFrame(render);
    }

    const handleResize = () => {
      resize();
      if (prefersReducedMotion) drawStaticFrame();
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none bg-[#030616]"
      style={{
        background:
          'radial-gradient(ellipse 90% 60% at 15% 15%, rgba(30, 58, 138, 0.42), transparent 60%), radial-gradient(ellipse 80% 55% at 85% 25%, rgba(88, 28, 135, 0.34), transparent 58%), radial-gradient(ellipse 75% 50% at 55% 92%, rgba(14, 116, 144, 0.28), transparent 60%), linear-gradient(180deg, #020412 0%, #060b24 45%, #09102e 78%, #020514 100%)',
      }}
    >
      {/* Soft drifting nebula / galaxy clouds */}
      <div
        className="space-drift-slow absolute -left-32 top-[8%] h-[420px] w-[420px] rounded-full blur-3xl opacity-35"
        style={{
          background:
            'radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(59,130,246,0.18) 45%, transparent 72%)',
        }}
      />
      <div
        className="space-drift-reverse absolute -right-24 top-[35%] h-[500px] w-[500px] rounded-full blur-3xl opacity-30"
        style={{
          background:
            'radial-gradient(circle, rgba(168,85,247,0.48) 0%, rgba(79,70,229,0.2) 48%, transparent 74%)',
        }}
      />
      <div
        className="space-drift-slow absolute left-[28%] -bottom-24 h-[380px] w-[640px] rounded-full blur-3xl opacity-25"
        style={{
          background:
            'radial-gradient(ellipse, rgba(14,165,233,0.4) 0%, rgba(99,102,241,0.15) 55%, transparent 78%)',
        }}
      />

      {/* Moving starfield + shooting stars canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Ringed Gas Giant (upper right) */}
      <div className="space-float-planet-a absolute right-[4%] top-[10%] sm:right-[7%] sm:top-[11%] w-40 h-40 sm:w-56 sm:h-56">
        <svg viewBox="0 0 260 220" className="w-full h-full overflow-visible opacity-90">
          <defs>
            <radialGradient id="saturnBody" cx="34%" cy="32%" r="72%">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="32%" stopColor="#d99a5b" />
              <stop offset="68%" stopColor="#6b446d" />
              <stop offset="100%" stopColor="#171432" />
            </radialGradient>
            <linearGradient id="saturnRing" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.1" />
              <stop offset="25%" stopColor="#e2e8f0" stopOpacity="0.65" />
              <stop offset="50%" stopColor="#fde68a" stopOpacity="0.45" />
              <stop offset="78%" stopColor="#c4b5fd" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#818cf8" stopOpacity="0.08" />
            </linearGradient>
            <clipPath id="ringFrontClip">
              <rect x="0" y="110" width="260" height="110" />
            </clipPath>
            <clipPath id="ringBackClip">
              <rect x="0" y="0" width="260" height="110" />
            </clipPath>
          </defs>
          {/* Back half of rings */}
          <g transform="rotate(-18 130 110)" clipPath="url(#ringBackClip)">
            <ellipse cx="130" cy="110" rx="116" ry="28" fill="none" stroke="url(#saturnRing)" strokeWidth="14" />
            <ellipse cx="130" cy="110" rx="92" ry="22" fill="none" stroke="url(#saturnRing)" strokeWidth="5" opacity="0.7" />
          </g>
          {/* Planet sphere */}
          <circle cx="130" cy="110" r="56" fill="url(#saturnBody)" />
          {/* Soft atmospheric glow */}
          <circle cx="130" cy="110" r="56" fill="none" stroke="#fef3c7" strokeOpacity="0.22" strokeWidth="2" />
          {/* Front half of rings */}
          <g transform="rotate(-18 130 110)" clipPath="url(#ringFrontClip)">
            <ellipse cx="130" cy="110" rx="116" ry="28" fill="none" stroke="url(#saturnRing)" strokeWidth="14" />
            <ellipse cx="130" cy="110" rx="92" ry="22" fill="none" stroke="url(#saturnRing)" strokeWidth="5" opacity="0.7" />
          </g>
        </svg>
      </div>

      {/* Sapphire Ocean/Ice Planet (mid-left) */}
      <div className="space-float-planet-b absolute -left-10 top-[44%] sm:left-[3%] sm:top-[46%] w-28 h-28 sm:w-40 sm:h-40">
        <svg viewBox="0 0 180 180" className="w-full h-full overflow-visible opacity-85">
          <defs>
            <radialGradient id="icePlanet" cx="32%" cy="28%" r="74%">
              <stop offset="0%" stopColor="#bae6fd" />
              <stop offset="38%" stopColor="#0284c7" />
              <stop offset="72%" stopColor="#1e3a8a" />
              <stop offset="100%" stopColor="#050b21" />
            </radialGradient>
            <radialGradient id="iceGlow" cx="50%" cy="50%" r="50%">
              <stop offset="70%" stopColor="#38bdf8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="90" cy="90" r="84" fill="url(#iceGlow)" />
          <circle cx="90" cy="90" r="56" fill="url(#icePlanet)" />
          <ellipse cx="90" cy="90" rx="54" ry="12" transform="rotate(-12 90 90)" fill="#e0f2fe" opacity="0.14" />
          <ellipse cx="86" cy="108" rx="46" ry="8" transform="rotate(-12 86 108)" fill="#7dd3fc" opacity="0.12" />
        </svg>
      </div>

      {/* Distant Orbiting Moon + Subtle Ring (lower-right) */}
      <div className="space-float-planet-c absolute right-[8%] bottom-[9%] w-20 h-20 sm:w-28 sm:h-28">
        <svg viewBox="0 0 140 140" className="w-full h-full overflow-visible opacity-85">
          <defs>
            <radialGradient id="marsPlanet" cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor="#fed7aa" />
              <stop offset="36%" stopColor="#ea580c" />
              <stop offset="75%" stopColor="#7c2d12" />
              <stop offset="100%" stopColor="#1b0d14" />
            </radialGradient>
          </defs>
          <circle cx="70" cy="70" r="38" fill="url(#marsPlanet)" />
          <circle cx="56" cy="60" r="7" fill="#7c2d12" opacity="0.28" />
          <circle cx="80" cy="82" r="9" fill="#431407" opacity="0.25" />
          <circle cx="64" cy="88" r="4" fill="#431407" opacity="0.22" />
        </svg>
      </div>

      {/* Small Pale Moon (upper-left) */}
      <div className="space-float-planet-b absolute left-[16%] top-[14%] w-10 h-10 sm:w-12 sm:h-12 opacity-75">
        <svg viewBox="0 0 60 60" className="w-full h-full">
          <defs>
            <radialGradient id="paleMoon" cx="30%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="55%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#1e293b" />
            </radialGradient>
          </defs>
          <circle cx="30" cy="30" r="22" fill="url(#paleMoon)" />
          <circle cx="24" cy="24" r="3.5" fill="#64748b" opacity="0.3" />
          <circle cx="36" cy="34" r="4.5" fill="#475569" opacity="0.25" />
        </svg>
      </div>
    </div>
  );
}
