import { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  z: number;
  r: number;
  tw: number;
  tint: boolean;
}

interface Comet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

function readGlow(): string {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--bp-glow').trim();
    return v || '168, 85, 247';
  } catch {
    return '168, 85, 247';
  }
}

export default function Starfield({ density = 1 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch {}

    let w = 0;
    let h = 0;
    let dpr = 1;
    let stars: Star[] = [];
    let comet: Comet | null = null;
    let glow = readGlow();
    let raf = 0;
    let last = performance.now();
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

    const seed = () => {
      const count = Math.round(Math.min(420, (w * h) / 5200) * density);
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        z: 0.25 + Math.random() * 0.75,
        r: 0.35 + Math.random() * 1.15,
        tw: Math.random() * Math.PI * 2,
        tint: Math.random() < 0.22
      }));
    };

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    };

    const lowPower = () => document.documentElement.dataset.lowpower === '1';

    const draw = (dt: number, animate: boolean) => {
      ctx.clearRect(0, 0, w, h);
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;
      for (const s of stars) {
        if (animate) {
          s.y -= s.z * dt * 0.006;
          s.x += s.z * dt * 0.0022;
          s.tw += dt * 0.0016 * s.z;
          if (s.y < -4) { s.y = h + 4; s.x = Math.random() * w; }
          if (s.x > w + 4) { s.x = -4; }
        }
        const px = s.x + mouse.x * s.z * 14;
        const py = s.y + mouse.y * s.z * 14;
        const a = 0.35 + 0.55 * s.z * (0.65 + 0.35 * Math.sin(s.tw));
        ctx.beginPath();
        ctx.arc(px, py, s.r * s.z + 0.2, 0, Math.PI * 2);
        ctx.fillStyle = s.tint ? `rgba(${glow}, ${a})` : `rgba(255, 255, 255, ${a})`;
        ctx.fill();
      }
      if (!animate) return;
      if (!comet && Math.random() < dt * 0.00004) {
        comet = { x: Math.random() * w * 0.7, y: Math.random() * h * 0.35, vx: 0.55 + Math.random() * 0.4, vy: 0.22 + Math.random() * 0.18, life: 1 };
      }
      if (comet) {
        comet.x += comet.vx * dt;
        comet.y += comet.vy * dt;
        comet.life -= dt * 0.0011;
        const tail = 90;
        const grad = ctx.createLinearGradient(comet.x, comet.y, comet.x - comet.vx * tail, comet.y - comet.vy * tail);
        grad.addColorStop(0, `rgba(255, 255, 255, ${Math.max(0, comet.life)})`);
        grad.addColorStop(1, `rgba(${glow}, 0)`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(comet.x, comet.y);
        ctx.lineTo(comet.x - comet.vx * tail, comet.y - comet.vy * tail);
        ctx.stroke();
        if (comet.life <= 0 || comet.x > w + 100 || comet.y > h + 100) comet = null;
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      if (!document.hidden) draw(dt, !lowPower());
      raf = requestAnimationFrame(loop);
    };

    const onMove = (e: PointerEvent) => {
      mouse.tx = (e.clientX / Math.max(1, w)) - 0.5;
      mouse.ty = (e.clientY / Math.max(1, h)) - 0.5;
    };
    const onTheme = () => { glow = readGlow(); if (reduce) draw(0, false); };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('bp-theme', onTheme);
    if (reduce) {
      draw(0, false);
    } else {
      window.addEventListener('pointermove', onMove, { passive: true });
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('bp-theme', onTheme);
      window.removeEventListener('pointermove', onMove);
    };
  }, [density]);

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[56rem] h-[28rem] rounded-full blur-[140px] bp-nebula" style={{ background: 'rgba(var(--bp-glow), 0.20)' }} />
      <div className="absolute -bottom-48 left-[20%] w-[40rem] h-[26rem] rounded-full blur-[140px] bp-nebula bp-nebula-slow" style={{ background: 'rgba(var(--bp-glow), 0.16)' }} />
      <canvas ref={ref} className="absolute inset-0" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,rgba(0,0,0,0.25)_60%,rgba(0,0,0,0.75)_100%)]" />
    </div>
  );
}
