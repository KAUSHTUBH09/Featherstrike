import { useEffect, useRef, useState } from 'react';

interface IntroAnimationProps {
  onComplete: () => void;
}

const POSES: number[][] = [
  [0, 0, 0, -60, 2, -92, -28, -30, -14, -4, 26, -32, 40, -8, -18, 42, -30, 92, 22, 44, 28, 92, -1.9],
  [0.55, 34, -8, -52, -6, -84, -40, -42, -52, -76, 28, -62, 46, -92, -38, 24, -30, 62, 34, 28, 30, 58, -2.6],
  [1.25, -118, -16, -56, -18, -90, -52, -70, -46, -28, 20, -98, 32, -140, -16, 44, -62, 56, 22, 40, 0, 84, 2.7],
  [1.55, -132, 2, -62, 4, -94, 4, -106, 14, -152, 28, -44, 16, -16, -22, 42, -52, 76, 18, 44, 26, 90, -1.25],
  [2.0, -30, 22, -54, 34, -82, 48, -34, 36, 8, -10, -40, -36, -22, 8, 46, -4, 92, 36, 36, 30, 84, 1.9],
];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);

function getPose(t: number): number[] {
  let i = 0;
  while (i < POSES.length - 2 && t > POSES[i + 1][0]) i++;
  const a = POSES[i];
  const b = POSES[i + 1];
  const k = ease(clamp01((t - a[0]) / (b[0] - a[0])));
  return a.map((v, j) => mix(v, b[j], k));
}

export function IntroAnimation({ onComplete }: IntroAnimationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const doneRef = useRef(false);
  const [closing, setClosing] = useState(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    setClosing(true);
    window.setTimeout(() => onComplete(), 750);
  };

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onComplete();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onComplete();
      return;
    }

    let prev: number | null = null;
    let s = 0;
    let rafId = 0;

    const limb = (pts: [number, number][], w: number) => {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    };

    const drawPlayer = (t: number, ox: number, gy: number, u: number, alpha: number) => {
      const q = getPose(t);
      const hy = gy - (92 - q[1]) * u;
      const pt = (i: number): [number, number] => [ox + q[i] * u, hy + q[i + 1] * u];
      const hip: [number, number] = [ox, hy];
      const ch = pt(2);
      const hd = pt(4);
      const hand = pt(8);

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#eaf6ff';
      ctx.fillStyle = '#eaf6ff';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      limb([hip, pt(14), pt(16)], 17 * u);
      limb([hip, pt(18), pt(20)], 17 * u);
      limb([hip, ch], 30 * u);
      limb([ch, pt(10), pt(12)], 12 * u);
      limb([ch, pt(6), hand], 12 * u);

      ctx.beginPath();
      ctx.arc(hd[0], hd[1], 17 * u, 0, Math.PI * 2);
      ctx.fill();

      const a = q[22];
      const ex = hand[0] + Math.cos(a) * 48 * u;
      const ey = hand[1] + Math.sin(a) * 48 * u;
      ctx.strokeStyle = '#d8ff3e';
      limb([hand, [ex, ey]], 4 * u);
      ctx.lineWidth = 4 * u;
      ctx.beginPath();
      ctx.ellipse(ex + Math.cos(a) * 24 * u, ey + Math.sin(a) * 24 * u, 26 * u, 19 * u, a, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    const drawBird = (px: number, py: number, a: number, z: number) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a);
      ctx.scale(z, z);
      ctx.strokeStyle = '#fff';
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(4, -6);
      ctx.lineTo(-32, -19);
      ctx.lineTo(-32, 19);
      ctx.lineTo(4, 6);
      ctx.fill();
      ctx.stroke();
      for (const k of [-10, 0, 10]) {
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(-32, k);
        ctx.stroke();
      }
      ctx.fillStyle = '#d8ff3e';
      ctx.beginPath();
      ctx.arc(5, 0, 8, -1.57, 1.57);
      ctx.fill();
      ctx.restore();
    };

    const frame = (now: number) => {
      if (doneRef.current) return;
      const dt = Math.min((now - (prev ?? now)) / 1000, 0.05);
      prev = now;
      s += dt * (s > 1.3 && s < 1.6 ? 0.35 : 1);

      const dpr = window.devicePixelRatio || 1;
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      if (W > 0 && H > 0) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const u = Math.min(W / 620, H / 640);
        const gy = H * 0.78;
        const ox = W * 0.34;
        const HIT = 1.55;
        const after = s - HIT;

        const bg = ctx.createRadialGradient(W / 2, H * 0.35, 0, W / 2, H * 0.35, Math.max(W, H));
        bg.addColorStop(0, '#0d4a86');
        bg.addColorStop(1, '#020b18');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        ctx.save();
        if (after > 0.28 && after < 0.55) {
          ctx.translate((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
        }

        ctx.fillStyle = 'rgba(124,200,255,0.07)';
        for (const k of [0.15, 0.5, 0.85]) {
          ctx.beginPath();
          ctx.moveTo(W * k - 8, 0);
          ctx.lineTo(W * k + 8, 0);
          ctx.lineTo(W * k + W * 0.18, gy);
          ctx.lineTo(W * k - W * 0.18, gy);
          ctx.fill();
        }

        ctx.strokeStyle = 'rgba(143,208,255,0.4)';
        ctx.lineWidth = 2;
        for (let i = -6; i <= 6; i++) {
          ctx.beginPath();
          ctx.moveTo(W / 2 + i * W * 0.06, gy - 70 * u);
          ctx.lineTo(W / 2 + i * W * 0.2, H);
          ctx.stroke();
        }
        for (const y of [gy - 70 * u, gy, H - 20]) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath();
        ctx.moveTo(W * 0.6, gy);
        ctx.lineTo(W * 0.6, gy - 130 * u);
        ctx.stroke();

        const q = getPose(HIT);
        const a = q[22];
        const hit: [number, number] = [
          ox + (q[8] + Math.cos(a) * 72) * u,
          gy - (92 - q[1]) * u + (q[9] + Math.sin(a) * 72) * u,
        ];
        const land: [number, number] = [W * 0.8, gy + 28 * u];

        if (s > 1.2 && s < 1.9) {
          for (let i = 3; i > 0; i--) {
            drawPlayer(s - i * 0.07, ox, gy, u, 0.09 * (4 - i));
          }
        }
        drawPlayer(Math.min(s, 2), ox, gy, u, 1);

        if (s < HIT) {
          const k = clamp01(s / HIT);
          drawBird(
            mix(W * 0.85, hit[0], k),
            mix(H * 0.55, hit[1], k) - Math.sin(k * Math.PI) * H * 0.3,
            mix(-2.4, 2, k),
            1.3 * u
          );
        } else {
          const k = clamp01(after / 0.28);
          const px = mix(hit[0], land[0], k);
          const py = mix(hit[1], land[1], k);
          const an = Math.atan2(land[1] - hit[1], land[0] - hit[0]);
          const tr = ctx.createLinearGradient(hit[0], hit[1], px, py + 0.1);
          tr.addColorStop(0, 'rgba(216,255,62,0)');
          tr.addColorStop(1, '#d8ff3e');
          ctx.globalAlpha = clamp01(1 - (after - 0.4) * 2);
          ctx.strokeStyle = tr;
          ctx.lineWidth = 14 * u;
          ctx.beginPath();
          ctx.moveTo(hit[0], hit[1]);
          ctx.lineTo(px, py);
          ctx.stroke();
          ctx.globalAlpha = 1;

          if (after < 0.18) {
            ctx.strokeStyle = `rgba(255,255,255,${1 - after / 0.18})`;
            ctx.lineWidth = 3;
            for (let i = 0; i < 12; i++) {
              const g = i * 0.524;
              const r = 30 * u + after * 500 * u;
              ctx.beginPath();
              ctx.moveTo(hit[0] + Math.cos(g) * r * 0.4, hit[1] + Math.sin(g) * r * 0.4);
              ctx.lineTo(hit[0] + Math.cos(g) * r, hit[1] + Math.sin(g) * r);
              ctx.stroke();
            }
          }

          drawBird(px, py, an, 1.3 * u);

          if (k === 1) {
            const b = after - 0.28;
            for (const lag of [0, 0.15, 0.3]) {
              const r = Math.max(b - lag, 0) * 420 * u;
              ctx.strokeStyle = `rgba(216,255,62,${clamp01(1 - (b - lag) * 1.3)})`;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.ellipse(land[0], land[1], r, r * 0.3, 0, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.fillStyle = `rgba(216,255,62,${clamp01(1 - b)})`;
            for (let i = 0; i < 22; i++) {
              const g = 3.4 + i * 0.12;
              const v = (80 + ((i * 53) % 160)) * u;
              ctx.fillRect(
                land[0] + Math.cos(g) * v * b * 2,
                land[1] + Math.sin(g) * v * b * 2 + 300 * u * b * b,
                3,
                3
              );
            }
          }
        }
        ctx.restore();

        if (after > 0.45) {
          const k = ease(clamp01((after - 0.45) / 0.45));
          const f = Math.min(W / 8.5, 104);
          ctx.textAlign = 'center';
          ctx.globalAlpha = k;
          ctx.fillStyle = '#fff';
          ctx.font = `italic 800 ${f}px 'Barlow Condensed','Arial Narrow',sans-serif`;
          ctx.fillText('FEATHERSTRIKE', W / 2, H * 0.2 + (1 - k) * 30, W * 0.92);
          ctx.fillStyle = '#d8ff3e';
          ctx.fillRect(W / 2 - k * f * 1.6, H * 0.2 + 14, k * f * 3.2, 4);
          ctx.font = `600 ${f * 0.3}px Barlow,sans-serif`;
          ctx.fillText('B A D M I N T O N   A C A D E M Y', W / 2, H * 0.2 + f * 0.55, W * 0.9);
          ctx.globalAlpha = 1;
        }

        if (after > 1.9) {
          finish();
          return;
        }
      }
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#031225] transition-transform duration-700 ease-in-out ${
        closing ? '-translate-y-full pointer-events-none' : 'translate-y-0'
      }`}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <button
        type="button"
        onClick={finish}
        className="absolute right-5 bottom-5 rounded-full border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20 cursor-pointer"
      >
        Skip intro
      </button>
    </div>
  );
}
