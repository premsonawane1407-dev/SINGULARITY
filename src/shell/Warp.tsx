/** The jump between two places: stars stretching past, the destination's name, and the new scene underneath at the middle. */
import { useEffect, useRef } from 'react';
import { destinationOfZone } from '../progress/catalogue';
import { useSimulationStore } from '../stores/simulationStore';
import { shellStore, type Journey } from './shellStore';

const COLOURS = ['255, 244, 228', '245, 180, 85', '255, 107, 61'];

export function Warp({ journey }: { journey: Journey }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useSimulationStore((s) => s.params.reducedMotion);
  const duration = reduced || navigator.webdriver ? 500 : 1900;
  const destination = destinationOfZone(journey.to);

  useEffect(() => {
    const arrive = setTimeout(() => shellStore.getState().arrive(), duration * 0.55);
    const end = setTimeout(() => shellStore.getState().endJourney(), duration);
    return () => {
      clearTimeout(arrive);
      clearTimeout(end);
    };
  }, [journey.id, duration]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || reduced) return;
    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    const stars = Array.from({ length: 420 }, (_, i) => ({ x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2, z: Math.random() * 0.95 + 0.05, c: COLOURS[i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0]! }));
    const start = performance.now();
    let last = start;
    let raf = 0;
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // accelerate, then settle
      const speed = 0.15 + 2.6 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 2);
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';
      for (const s of stars) {
        const before = s.z;
        s.z -= dt * speed * 0.6;
        if (s.z < 0.04) s.z += 0.95;
        const tail = Math.min(1, before + speed * 0.03);
        const scale = Math.max(w, h) * 0.35;
        ctx.strokeStyle = `rgba(${s.c}, ${Math.min(1, (1.05 - s.z) * 1.2)})`;
        ctx.lineWidth = Math.max(0.6, (1 - s.z) * 2.4);
        ctx.beginPath();
        ctx.moveTo(w / 2 + (s.x / tail) * scale, h / 2 + (s.y / tail) * scale);
        ctx.lineTo(w / 2 + (s.x / s.z) * scale, h / 2 + (s.y / s.z) * scale);
        ctx.stroke();
      }
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [journey.id, duration, reduced]);

  return (
    <div className="warp" style={{ animationDuration: `${duration}ms` }} role="status" data-testid="warp">
      <canvas ref={canvasRef} aria-hidden="true" />
      <p className="warp-label">
        <span className="eyebrow-wide">Setting course</span>
        <span className="warp-name">{destination.name}</span>
        <span className="warp-distance">{destination.distance}</span>
      </p>
    </div>
  );
}
