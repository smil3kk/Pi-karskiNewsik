import { useEffect, useRef, useState, type CSSProperties } from 'react';

const C = ['#30D158', '#0A84FF', '#FFB340', '#BF5AF2', '#FF375F', '#5AC8FA'];
const P = Array.from({ length: 24 }, (_, i) => {
  const a = (i * 2.4) % 6.28, d = 65 + ((i * 29) % 125);
  return [Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d + 120), ((i * 73) % 480) - 240, (i % 6) * 35, 5 + (i % 4), 7 + (i % 4), C[i % 6]] as const;
});

export function ConfettiBurst({ active }: { active: boolean }) {
  const [k, setK] = useState(0);
  const p = useRef(active);
  useEffect(() => {
    if (active && !p.current && !globalThis.matchMedia?.('(prefers-reduced-motion:reduce)').matches) setK((n) => n + 1);
    p.current = active;
  }, [active]);
  useEffect(() => {
    if (!k) return;
    const t = setTimeout(() => setK(0), 1600);
    return () => clearTimeout(t);
  }, [k]);
  if (!k) return null;
  return (
    <div key={k} aria-hidden="true" data-testid="victory-confetti-burst" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      <style>{`@keyframes cf{0%{opacity:1;transform:scale(.6)}20%{opacity:1}100%{opacity:0;transform:translate3d(var(--x),var(--y),0) rotate(var(--r))}}@media(prefers-reduced-motion:reduce){.cf{display:none}}`}</style>
      {P.map(([x, y, r, d, w, h, c], i) => (
        <span key={i} className="cf absolute left-1/2 top-[38%] rounded-[2px]" style={{ width: w, height: h, background: c, '--x': `${x}px`, '--y': `${y}px`, '--r': `${r}deg`, animation: `cf 1.4s ease-out ${d}ms forwards` } as CSSProperties} />
      ))}
    </div>
  );
}
