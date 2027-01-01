import React, { useEffect, useRef } from 'react';

interface FocusRainCanvasProps {
  /** Subtle tint adjustment for light nature wallpapers vs dark scenes. */
  lightBackdrop?: boolean;
  /** Pauses the animation loop (e.g. session paused or app backgrounded). */
  paused?: boolean;
  className?: string;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  width: number;
  speed: number;
  alpha: number;
  layer: 0 | 1 | 2;
  /** Slight individual wind variance so drops never fall in lockstep. */
  driftFactor: number;
}

interface GlassBead {
  x: number;
  y: number;
  r: number;
  speed: number;
  alpha: number;
  /** Hesitation phase so beads pause & gently slip down like real rain on glass. */
  phase: number;
  slideFreq: number;
  tailLen: number;
}

interface SplashFleck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  alpha: number;
}

function createDrop(w: number, h: number, layer: 0 | 1 | 2, randomY: boolean): RainDrop {
  if (layer === 0) {
    // Far atmospheric mist rain
    return {
      x: Math.random() * (w + 120) - 40,
      y: randomY ? Math.random() * h : -Math.random() * 140 - 20,
      len: 10 + Math.random() * 10,
      width: 0.55 + Math.random() * 0.3,
      speed: 250 + Math.random() * 140,
      alpha: 0.06 + Math.random() * 0.08,
      layer,
      driftFactor: 0.72 + Math.random() * 0.28,
    };
  }
  if (layer === 1) {
    // Mid-depth rainfall streaks
    return {
      x: Math.random() * (w + 140) - 40,
      y: randomY ? Math.random() * h : -Math.random() * 160 - 30,
      len: 19 + Math.random() * 17,
      width: 0.85 + Math.random() * 0.45,
      speed: 470 + Math.random() * 230,
      alpha: 0.14 + Math.random() * 0.11,
      layer,
      driftFactor: 0.85 + Math.random() * 0.3,
    };
  }
  // Near foreground drops (bigger, faster, brighter wet tips)
  return {
    x: Math.random() * (w + 160) - 40,
    y: randomY ? Math.random() * h : -Math.random() * 200 - 45,
    len: 30 + Math.random() * 28,
    width: 1.2 + Math.random() * 0.7,
    speed: 780 + Math.random() * 380,
    alpha: 0.22 + Math.random() * 0.17,
    layer,
    driftFactor: 0.95 + Math.random() * 0.25,
  };
}

function createBead(w: number, h: number, randomY: boolean): GlassBead {
  const r = 1.4 + Math.random() * 2.1;
  return {
    x: Math.random() * w,
    y: randomY ? Math.random() * h : -12 - Math.random() * 40,
    r,
    speed: 5 + Math.random() * 15,
    alpha: 0.14 + Math.random() * 0.18,
    phase: Math.random() * Math.PI * 2,
    slideFreq: 0.35 + Math.random() * 0.55,
    tailLen: 6 + Math.random() * 14,
  };
}

function targetDropCount(w: number, h: number): number {
  const area = w * h;
  // Adaptive budget: ~48-60 on phones, ~75-92 on tablets/desktops
  return Math.max(44, Math.min(92, Math.round(area / 7500)));
}

function targetBeadCount(w: number): number {
  return Math.max(8, Math.min(16, Math.round(w / 72)));
}

/**
 * Lightweight DPR-capped HTML5 Canvas rain effect with 3 parallax depth layers,
 * subtle wind breathing, clinging glass beads, and soft micro-splashes.
 * Automatically freezes during Android rotation transitions, pauses, and reduced motion.
 */
export const FocusRainCanvas: React.FC<FocusRainCanvasProps> = React.memo(
  ({ lightBackdrop = false, paused = false, className = '' }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const pausedRef = useRef(paused);
    const lightRef = useRef(lightBackdrop);
    const syncRunStateRef = useRef<(() => void) | null>(null);

    useEffect(() => {
      pausedRef.current = paused;
      syncRunStateRef.current?.();
    }, [paused]);

    useEffect(() => {
      lightRef.current = lightBackdrop;
    }, [lightBackdrop]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;

      const reduceMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      let width = 1;
      let height = 1;
      let dpr = 1;
      let drops: RainDrop[] = [];
      let beads: GlassBead[] = [];
      let splashes: SplashFleck[] = [];
      let rafId: number | null = null;
      let lastTime = 0;
      let elapsed = 0;
      let isRotating = false;
      let destroyed = false;

      const rgb = () => (lightRef.current ? '34, 62, 56' : '214, 236, 255');
      const tipRgb = () => (lightRef.current ? '255, 255, 255' : '240, 249, 255');

      const seedParticles = (prevW: number, prevH: number) => {
        const count = targetDropCount(width, height);
        const beadCount = targetBeadCount(width);

        if (drops.length === 0 || prevW <= 1 || prevH <= 1) {
          drops = [];
          for (let i = 0; i < count; i++) {
            const frac = i / count;
            const layer: 0 | 1 | 2 = frac < 0.45 ? 0 : frac < 0.83 ? 1 : 2;
            drops.push(createDrop(width, height, layer, true));
          }
          beads = Array.from({ length: beadCount }, () => createBead(width, height, true));
          return;
        }

        // Smoothly remap existing particles on Portrait <-> Landscape resize
        const sx = width / prevW;
        const sy = height / prevH;
        for (const d of drops) {
          d.x *= sx;
          d.y *= sy;
        }
        for (const b of beads) {
          b.x *= sx;
          b.y *= sy;
        }
        while (drops.length < count) {
          const r = Math.random();
          drops.push(createDrop(width, height, r < 0.45 ? 0 : r < 0.83 ? 1 : 2, true));
        }
        if (drops.length > count) drops.length = count;
        while (beads.length < beadCount) {
          beads.push(createBead(width, height, true));
        }
        if (beads.length > beadCount) beads.length = beadCount;
      };

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        const nextW = Math.max(1, Math.round(rect.width || window.innerWidth));
        const nextH = Math.max(1, Math.round(rect.height || window.innerHeight));
        const nextDpr = Math.min(window.devicePixelRatio || 1, 1.5);
        if (nextW === width && nextH === height && nextDpr === dpr) return;

        const prevW = width;
        const prevH = height;
        width = nextW;
        height = nextH;
        dpr = nextDpr;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        seedParticles(prevW, prevH);
      };

      const drawFrame = (dt: number, advance: boolean) => {
        ctx.clearRect(0, 0, width, height);
        const baseColor = rgb();
        const headColor = tipRgb();

        if (advance) {
          elapsed += dt;
        }

        // Calm night breeze swaying slowly between gentle angles (~4° to ~8°)
        const windSpeed = -46 + Math.sin(elapsed * 0.42) * 18 + Math.sin(elapsed * 0.17) * 8;
        ctx.lineCap = 'round';

        // 1) Layer 0 — far misty drops (batched single stroke for ultra-low GPU cost)
        ctx.beginPath();
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          if (d.layer !== 0) continue;
          if (advance) {
            d.x += windSpeed * d.driftFactor * dt;
            d.y += d.speed * dt;
            if (d.y > height + 30 || d.x < -80) {
              const nd = createDrop(width, height, 0, false);
              drops[i] = nd;
              continue;
            }
          }
          const dx = (windSpeed * d.driftFactor * d.len) / d.speed;
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - dx, d.y - d.len);
        }
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = `rgba(${baseColor}, ${lightRef.current ? 0.11 : 0.095})`;
        ctx.stroke();

        // 2) Layer 1 — mid rainfall streaks (two alpha buckets for natural depth)
        for (let bucket = 0; bucket < 2; bucket++) {
          ctx.beginPath();
          for (let i = 0; i < drops.length; i++) {
            const d = drops[i];
            if (d.layer !== 1 || (i & 1) !== bucket) continue;
            if (advance) {
              d.x += windSpeed * d.driftFactor * dt;
              d.y += d.speed * dt;
              if (d.y > height + 40 || d.x < -90) {
                drops[i] = createDrop(width, height, 1, false);
                continue;
              }
            }
            const dx = (windSpeed * d.driftFactor * d.len) / d.speed;
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x - dx, d.y - d.len);
          }
          ctx.lineWidth = bucket === 0 ? 0.9 : 1.15;
          ctx.strokeStyle = `rgba(${baseColor}, ${
            lightRef.current ? (bucket === 0 ? 0.15 : 0.21) : bucket === 0 ? 0.15 : 0.22
          })`;
          ctx.stroke();
        }

        // 3) Layer 2 — foreground drops with tapered gradient tails & wet tip highlights
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          if (d.layer !== 2) continue;
          if (advance) {
            d.x += windSpeed * d.driftFactor * dt;
            d.y += d.speed * dt;
            if (d.y > height * (0.9 + Math.random() * 0.14) || d.x < -100) {
              // Subtle micro-splash when a near drop hits the bottom mist zone
              if (d.y >= height * 0.88 && d.x >= 0 && d.x <= width && splashes.length < 18) {
                const sy = Math.min(height - 2, d.y);
                for (let s = 0; s < 2; s++) {
                  const dir = s === 0 ? -1 : 1;
                  splashes.push({
                    x: d.x,
                    y: sy,
                    vx: dir * (16 + Math.random() * 28),
                    vy: -(24 + Math.random() * 32),
                    life: 0,
                    maxLife: 0.16 + Math.random() * 0.12,
                    alpha: Math.min(0.32, d.alpha * 0.85),
                  });
                }
              }
              drops[i] = createDrop(width, height, 2, false);
              continue;
            }
          }
          const dx = (windSpeed * d.driftFactor * d.len) / d.speed;
          const tailX = d.x - dx;
          const tailY = d.y - d.len;
          const grad = ctx.createLinearGradient(tailX, tailY, d.x, d.y);
          grad.addColorStop(0, `rgba(${baseColor}, 0)`);
          grad.addColorStop(0.7, `rgba(${baseColor}, ${d.alpha * 0.65})`);
          grad.addColorStop(1, `rgba(${headColor}, ${d.alpha})`);
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(d.x, d.y);
          ctx.lineWidth = d.width;
          ctx.strokeStyle = grad;
          ctx.stroke();
        }

        // 4) Soft bottom mist micro-splashes
        if (splashes.length > 0) {
          ctx.fillStyle = `rgba(${headColor}, 0.35)`;
          for (let i = splashes.length - 1; i >= 0; i--) {
            const sp = splashes[i];
            if (advance) {
              sp.life += dt;
              sp.x += sp.vx * dt;
              sp.y += sp.vy * dt;
              sp.vy += 220 * dt;
              if (sp.life >= sp.maxLife) {
                splashes.splice(i, 1);
                continue;
              }
            }
            const t = 1 - sp.life / sp.maxLife;
            ctx.globalAlpha = sp.alpha * t;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 1.05, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        // 5) Sparse realistic window glass droplets with faint specular glints
        for (let i = 0; i < beads.length; i++) {
          const b = beads[i];
          if (advance) {
            const pulse = Math.max(0.08, Math.sin(elapsed * b.slideFreq + b.phase) * 0.5 + 0.45);
            b.y += b.speed * pulse * dt;
            b.x += Math.sin(elapsed * 1.1 + b.phase) * 1.6 * dt;
            if (b.y > height + 24) {
              beads[i] = createBead(width, height, false);
              continue;
            }
          }
          // Faint wet streak trail above sliding bead
          const trailGrad = ctx.createLinearGradient(b.x, b.y - b.tailLen, b.x, b.y);
          trailGrad.addColorStop(0, `rgba(${baseColor}, 0)`);
          trailGrad.addColorStop(1, `rgba(${baseColor}, ${b.alpha * 0.45})`);
          ctx.beginPath();
          ctx.moveTo(b.x, b.y - b.tailLen);
          ctx.lineTo(b.x, b.y);
          ctx.lineWidth = b.r * 0.65;
          ctx.strokeStyle = trailGrad;
          ctx.stroke();

          // Soft body + crisp tiny top-left light reflection
          ctx.beginPath();
          ctx.ellipse(b.x, b.y, b.r * 0.85, b.r * 1.08, 0, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${baseColor}, ${b.alpha * 0.55})`;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(b.x - b.r * 0.25, b.y - b.r * 0.3, Math.max(0.55, b.r * 0.28), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${headColor}, ${Math.min(0.65, b.alpha * 1.9)})`;
          ctx.fill();
        }
      };

      const shouldRun = () =>
        !destroyed && !pausedRef.current && !document.hidden && !isRotating && !reduceMotion;

      const tick = (now: number) => {
        rafId = null;
        if (!shouldRun()) return;
        const dt = lastTime > 0 ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
        lastTime = now;
        drawFrame(dt, true);
        rafId = window.requestAnimationFrame(tick);
      };

      const startLoop = () => {
        if (reduceMotion) {
          drawFrame(0, false);
          return;
        }
        if (rafId !== null || !shouldRun()) return;
        lastTime = 0;
        rafId = window.requestAnimationFrame(tick);
      };

      const stopLoop = () => {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      };

      const syncRunState = () => {
        if (shouldRun()) startLoop();
        else stopLoop();
      };
      syncRunStateRef.current = syncRunState;

      resize();
      // Paint one immediate frame so rain appears instantly with zero blank beat
      drawFrame(0, false);
      startLoop();

      const ro =
        typeof ResizeObserver === 'function'
          ? new ResizeObserver(() => {
              resize();
              if (!shouldRun()) drawFrame(0, false);
            })
          : null;
      ro?.observe(canvas);

      const onVisibility = () => syncRunState();
      document.addEventListener('visibilitychange', onVisibility);

      // Watch Focus Lock overlay's rotation class so the loop pauses smoothly during rotate
      const overlayEl = canvas.closest('[role="dialog"]');
      const mo =
        overlayEl && typeof MutationObserver === 'function'
          ? new MutationObserver(() => {
              const rotatingNow = overlayEl.classList.contains('focus-overlay-rotating');
              if (rotatingNow !== isRotating) {
                isRotating = rotatingNow;
                syncRunState();
              }
            })
          : null;
      if (overlayEl && mo) {
        isRotating = overlayEl.classList.contains('focus-overlay-rotating');
        mo.observe(overlayEl, { attributes: true, attributeFilter: ['class'] });
      }

      return () => {
        destroyed = true;
        syncRunStateRef.current = null;
        stopLoop();
        ro?.disconnect();
        mo?.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
      />
    );
  }
);

FocusRainCanvas.displayName = 'FocusRainCanvas';
