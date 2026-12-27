import { ReactNode, useEffect, useRef, useState } from 'react';

interface Reveal3DProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}

/**
 * Scroll-driven 3D depth reveal wrapper (translate3d + gentle rotateX settle).
 * Content stays visible immediately if reduced-motion is enabled.
 */
export function Reveal3D({ children, className = '', delayMs = 0 }: Reveal3DProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: `${delayMs}ms`,
        transform: visible
          ? 'perspective(1200px) translate3d(0, 0, 0) rotateX(0deg)'
          : 'perspective(1200px) translate3d(0, 34px, -48px) rotateX(6deg)',
        opacity: visible ? 1 : 0,
        transition:
          'transform 750ms cubic-bezier(0.16, 1, 0.3, 1), opacity 650ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className={`will-change-transform ${className}`}
    >
      {children}
    </div>
  );
}
