import { useEffect, useRef } from "react";

// Orthographic projection. Integrate the balls in a circular drum and draw
// the rear half of each brass hoop before the balls and its front half after.
export function Cage({ moving, draw }: { moving: boolean; draw: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const kick = useRef(0);
  useEffect(() => {
    if (draw) kick.current = performance.now() + 650;
  }, [draw]);
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const balls = Array.from({ length: 24 }, (_, i) => ({
      x: (i % 6) * 24 - 60,
      y: Math.floor(i / 6) * 23 - 45,
      vx: Math.sin(i * 5) * 92,
      vy: Math.cos(i) * 110,
    }));
    let angle = 0,
      last = performance.now(),
      frame = 0;
    const gold = ctx.createLinearGradient(-110, -110, 90, 120);
    ["#b16517", "#ffe3a0", "#ffbc34", "#da8524", "#ffeaae", "#c27419"].forEach(
      (color, i) => gold.addColorStop(i / 5, color),
    );
    function hoop(a: number, front: boolean) {
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) {
        const t = (i * Math.PI) / 32;
        const x = 108 * Math.sin(t) * Math.sin(a),
          y = 108 * Math.cos(t);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.lineWidth = front ? 2.6 : 1.6;
      ctx.globalAlpha = front ? 0.8 : 0.35;
      ctx.strokeStyle = gold;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    function physics(dt: number, speed: number) {
      for (const b of balls) {
        b.vy += 510 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        for (const b of balls.slice(i + 1)) {
          const dx = b.x - a.x,
            dy = b.y - a.y,
            d = Math.hypot(dx, dy);
          if (d >= 22 || !d) continue;
          const x = dx / d,
            y = dy / d,
            dist = (22 - d) * 0.5;
          a.x -= x * dist;
          a.y -= y * dist;
          b.x += x * dist;
          b.y += y * dist;
          const v = Math.min(0, (b.vx - a.vx) * x + (b.vy - a.vy) * y) * 0.87;
          a.vx += v * x;
          a.vy += v * y;
          b.vx -= v * x;
          b.vy -= v * y;
        }
        const d = Math.hypot(a.x, a.y);
        if (d > 96) {
          const x = a.x / d,
            y = a.y / d;
          a.x = 96 * x;
          a.y = 96 * y;
          const v = Math.max(0, a.vx * x + a.vy * y);
          a.vx -= 1.73 * v * x;
          a.vy -= 1.73 * v * y;
          const force = (speed * 90 - (-a.vx * y + a.vy * x)) * 0.19;
          a.vx -= force * y;
          a.vy += force * x;
          if (speed && y > 0.58 && x < -0.2 && Math.abs(a.vy) < 110)
            a.vy -= 120 + speed * 34;
        }
      }
    }
    function paint(now: number) {
      const speed = reduce || !moving ? 0 : now < kick.current ? 6 : 1.6;
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      angle += dt * speed;
      for (let i = 0; i < 4; i++) physics(dt / 4, speed);
      ctx.setTransform(2, 0, 0, 2, 300, 255);
      ctx.clearRect(-150, -128, 300, 280);
      ctx.lineCap = "round";
      ctx.strokeStyle = gold;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-128, 0);
      ctx.lineTo(-128, 126);
      ctx.lineTo(128, 126);
      ctx.lineTo(128, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-136, 0);
      ctx.lineTo(136, 0);
      ctx.stroke();
      ctx.fillStyle = "#17193e";
      ctx.beginPath();
      ctx.arc(0, 0, 109, 0, Math.PI * 2);
      ctx.fill();
      const angles = Array.from(
        { length: 24 },
        (_, i) => angle + (i * Math.PI) / 12,
      );
      angles.filter((a) => Math.cos(a) < 0).forEach((a) => hoop(a, false));
      for (const [i, b] of balls.entries()) {
        const fill = ctx.createRadialGradient(
          b.x - 4,
          b.y - 5,
          0,
          b.x,
          b.y,
          12,
        );
        fill.addColorStop(0, "white");
        fill.addColorStop(
          0.38,
          ["#ff4764", "#ffd944", "#44e9cc", "#a688ff", "#4a9bff"][i % 5],
        );
        fill.addColorStop(1, "#221143");
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      angles.filter((a) => Math.cos(a) >= 0).forEach((a) => hoop(a, true));
      ctx.lineWidth = 6;
      ctx.strokeStyle = gold;
      ctx.beginPath();
      ctx.arc(0, 0, 110, 0, Math.PI * 2);
      ctx.stroke();
      for (const y of [-72, -40, 0, 40, 72]) {
        const x = Math.sqrt(108 ** 2 - y ** 2);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-x, y);
        ctx.quadraticCurveTo(0, y + 17, x, y);
        ctx.stroke();
      }
      if (moving && !reduce) frame = requestAnimationFrame(paint);
    }
    paint(last);
    return () => cancelAnimationFrame(frame);
  }, [moving]);
  return <canvas aria-hidden ref={canvas} width={600} height={540} />;
}