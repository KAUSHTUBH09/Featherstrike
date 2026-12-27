import { ReactNode, useEffect, useRef, useState, MouseEvent } from 'react';

interface Tilt3DProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  glare?: boolean;
  scale?: number;
}

/**
 * Adds silky-smooth GPU-composited 3D perspective tilt + specular light sweep
 * on desktop hover, matching commercial 3D brand websites.
 */
export function Tilt3D({
  children,
  className = '',
  maxTilt = 8,
  glare = true,
  scale = 1.018,
}: Tilt3DProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [style, setStyle] = useState<{ transform: string; transition: string }>({
    transform: 'perspective(1100px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
    transition: 'transform 450ms cubic-bezier(0.16, 1, 0.3, 1)',
  });
  const [glarePos, setGlarePos] = useState({ x: 50, y: 50, opacity: 0 });
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    const reduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (reduced || coarse) setEnabled(false);
  }, []);

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!enabled || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotY = (px - 0.5) * (maxTilt * 2);
    const rotX = (0.5 - py) * (maxTilt * 2);

    setStyle({
      transform: `perspective(1100px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(
        2
      )}deg) scale3d(${scale}, ${scale}, ${scale})`,
      transition: 'transform 90ms ease-out',
    });
    if (glare) {
      setGlarePos({ x: px * 100, y: py * 100, opacity: 0.22 });
    }
  };

  const handleLeave = () => {
    if (!enabled) return;
    setStyle({
      transform: 'perspective(1100px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
      transition: 'transform 500ms cubic-bezier(0.16, 1, 0.3, 1)',
    });
    setGlarePos((prev) => ({ ...prev, opacity: 0 }));
  };

  return (
    <div
      ref={wrapRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={style}
      className={`relative will-change-transform ${className}`}
    >
      {children}
      {enabled && glare && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
          style={{
            opacity: glarePos.opacity,
            background: `radial-gradient(circle at ${glarePos.x}% ${glarePos.y}%, rgba(255,255,255,0.55) 0%, rgba(216,255,62,0.12) 28%, transparent 62%)`,
          }}
        />
      )}
    </div>
  );
}
