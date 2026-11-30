import React, { useEffect, useRef } from 'react';
import { soundEngine } from '../utils/sound';

export type GameStatus = 'IDLE' | 'PLAYING' | 'GAME_OVER';

interface FallingItem {
  id: number;
  kind: 'mango' | 'bomb';
  x: number;
  y: number;
  radius: number;
  speed: number;
  rotation: number;
  rotationSpeed: number;
  swayPhase: number;
  swayAmp: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface MangoGameCanvasProps {
  status: GameStatus;
  runId: number;
  touchDirection: -1 | 0 | 1;
  onScoreChange: (newScore: number) => void;
  onLivesChange: (newLives: number) => void;
  onGameOver: (finalScore: number) => void;
}

export const MangoGameCanvas: React.FC<MangoGameCanvasProps> = ({
  status,
  runId,
  touchDirection,
  onScoreChange,
  onLivesChange,
  onGameOver,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const statusRef = useRef<GameStatus>(status);
  const touchDirRef = useRef<-1 | 0 | 1>(touchDirection);
  const callbacksRef = useRef({ onScoreChange, onLivesChange, onGameOver });

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    touchDirRef.current = touchDirection;
  }, [touchDirection]);

  useEffect(() => {
    callbacksRef.current = { onScoreChange, onLivesChange, onGameOver };
  }, [onScoreChange, onLivesChange, onGameOver]);

  // Mutable simulation state stored in ref for 60fps loop without React re-renders
  const simRef = useRef({
    width: 640,
    height: 600,
    basketX: 320,
    basketVx: 0,
    basketWidth: 104,
    basketHeight: 38,
    basketBounce: 0,
    pointerActive: false,
    pointerTargetX: 320,
    keys: { left: false, right: false },
    items: [] as FallingItem[],
    particles: [] as Particle[],
    floatingTexts: [] as FloatingText[],
    nextId: 1,
    spawnTimerMs: 300,
    consecutiveBombs: 0,
    score: 0,
    lives: 3,
    shakeTime: 0,
    hitFlash: 0,
    elapsed: 0,
  });

  // Reset simulation whenever a new runId begins
  useEffect(() => {
    const sim = simRef.current;
    sim.items = [];
    sim.particles = [];
    sim.floatingTexts = [];
    sim.score = 0;
    sim.lives = 3;
    sim.spawnTimerMs = 250;
    sim.consecutiveBombs = 0;
    sim.shakeTime = 0;
    sim.hitFlash = 0;
    sim.basketBounce = 0;
    sim.basketVx = 0;
    sim.basketX = sim.width / 2;
    sim.pointerTargetX = sim.width / 2;
  }, [runId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        simRef.current.keys.left = true;
        simRef.current.pointerActive = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        simRef.current.keys.right = true;
        simRef.current.pointerActive = false;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        simRef.current.keys.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        simRef.current.keys.right = false;
      }
    };

    const handleBlur = () => {
      simRef.current.keys.left = false;
      simRef.current.keys.right = false;
      simRef.current.pointerActive = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const sim = simRef.current;
      const prevWidth = sim.width;
      sim.width = rect.width;
      sim.height = rect.height;
      sim.basketWidth = Math.min(112, Math.max(78, rect.width * 0.17));
      sim.basketHeight = Math.min(40, Math.max(32, rect.height * 0.065));

      if (prevWidth > 0) {
        const ratio = sim.basketX / prevWidth;
        sim.basketX = Math.max(
          sim.basketWidth / 2 + 8,
          Math.min(sim.width - sim.basketWidth / 2 - 8, ratio * sim.width)
        );
      } else {
        sim.basketX = sim.width / 2;
      }
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    let animId = 0;
    let lastTime = performance.now();

    const spawnItem = () => {
      const sim = simRef.current;
      const margin = Math.max(32, sim.basketWidth * 0.4);
      const usableWidth = Math.max(60, sim.width - margin * 2);

      // Bomb probability increases slightly as score climbs, capped for fairness
      let bombChance = Math.min(0.38, 0.22 + sim.score * 0.004);
      if (sim.consecutiveBombs >= 2) {
        bombChance = 0;
      }

      const kind: 'mango' | 'bomb' = Math.random() < bombChance ? 'bomb' : 'mango';
      if (kind === 'bomb') {
        sim.consecutiveBombs += 1;
      } else {
        sim.consecutiveBombs = 0;
      }

      // Pick X avoiding exact overlap with recently spawned items near the top
      let x = margin + Math.random() * usableWidth;
      for (let attempt = 0; attempt < 4; attempt++) {
        const tooClose = sim.items.some(
          (item) => item.y < 95 && Math.abs(item.x - x) < 52
        );
        if (!tooClose) break;
        x = margin + Math.random() * usableWidth;
      }

      const heightScale = Math.max(0.75, Math.min(1.25, sim.height / 620));
      const speedMultiplier = 1 + Math.min(sim.score * 0.048, 2.35);
      const baseSpeed = kind === 'mango' ? 215 : 230;
      const variance = 0.92 + Math.random() * 0.18;

      const radius = kind === 'mango' ? 20 : 19;

      sim.items.push({
        id: sim.nextId++,
        kind,
        x,
        y: -radius - 6,
        radius,
        speed: baseSpeed * speedMultiplier * heightScale * variance,
        rotation: (Math.random() - 0.5) * 0.4,
        rotationSpeed: (Math.random() - 0.5) * 1.4,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: kind === 'mango' ? 12 + Math.random() * 12 : 4,
      });
    };

    const emitParticles = (x: number, y: number, kind: 'mango' | 'bomb') => {
      const sim = simRef.current;
      const count = kind === 'mango' ? 11 : 16;
      const colors =
        kind === 'mango'
          ? ['#F59E0B', '#FBBF24', '#EA580C', '#84CC16']
          : ['#18181B', '#3F3F46', '#EF4444', '#F97316'];

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 70 + Math.random() * 150;
        sim.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          radius: 3 + Math.random() * 4,
          color: colors[i % colors.length],
          alpha: 1,
          life: 0,
          maxLife: 0.38 + Math.random() * 0.22,
        });
      }
    };

    const step = (dt: number) => {
      const sim = simRef.current;
      sim.elapsed += dt;

      if (sim.shakeTime > 0) {
        sim.shakeTime = Math.max(0, sim.shakeTime - dt);
      }
      if (sim.hitFlash > 0) {
        sim.hitFlash = Math.max(0, sim.hitFlash - dt * 2.5);
      }
      if (sim.basketBounce > 0) {
        sim.basketBounce = Math.max(0, sim.basketBounce - dt * 4.5);
      }

      // Update particles & floating text even after game over for smooth finish
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const p = sim.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          sim.particles.splice(i, 1);
          continue;
        }
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha = 1 - p.life / p.maxLife;
      }

      for (let i = sim.floatingTexts.length - 1; i >= 0; i--) {
        const ft = sim.floatingTexts[i];
        ft.life += dt;
        if (ft.life >= ft.maxLife) {
          sim.floatingTexts.splice(i, 1);
          continue;
        }
        ft.y -= 44 * dt;
      }

      if (statusRef.current !== 'PLAYING') {
        return;
      }

      const halfBasket = sim.basketWidth / 2;
      const minX = halfBasket + 8;
      const maxX = sim.width - halfBasket - 8;

      // Move basket via keyboard, touch buttons, or direct pointer drag
      const moveDir =
        (sim.keys.right ? 1 : 0) - (sim.keys.left ? 1 : 0) || touchDirRef.current;

      if (moveDir !== 0) {
        sim.pointerActive = false;
        const speed = Math.max(520, sim.width * 0.85);
        const targetVx = moveDir * speed;
        sim.basketVx += (targetVx - sim.basketVx) * Math.min(1, dt * 18);
        sim.basketX += sim.basketVx * dt;
      } else if (sim.pointerActive) {
        const prevX = sim.basketX;
        const clampedTarget = Math.max(minX, Math.min(maxX, sim.pointerTargetX));
        sim.basketX += (clampedTarget - sim.basketX) * Math.min(1, dt * 24);
        sim.basketVx = (sim.basketX - prevX) / Math.max(dt, 0.001);
      } else {
        sim.basketVx *= Math.pow(0.001, dt);
        if (Math.abs(sim.basketVx) < 4) sim.basketVx = 0;
        sim.basketX += sim.basketVx * dt;
      }

      if (sim.basketX < minX) {
        sim.basketX = minX;
        sim.basketVx = 0;
      } else if (sim.basketX > maxX) {
        sim.basketX = maxX;
        sim.basketVx = 0;
      }

      // Spawn timer scales faster as score climbs
      sim.spawnTimerMs -= dt * 1000;
      if (sim.spawnTimerMs <= 0) {
        spawnItem();
        const nextInterval = Math.max(330, 900 - sim.score * 15);
        sim.spawnTimerMs = nextInterval * (0.85 + Math.random() * 0.3);
      }

      const basketY = sim.height - 46;
      const catchTop = basketY - sim.basketHeight * 0.45;
      const catchBottom = basketY + sim.basketHeight * 0.4;

      for (let i = sim.items.length - 1; i >= 0; i--) {
        const item = sim.items[i];
        item.y += item.speed * dt;
        item.rotation += item.rotationSpeed * dt;
        item.swayPhase += dt * 2.4;

        const drawX = Math.max(
          item.radius + 6,
          Math.min(
            sim.width - item.radius - 6,
            item.x + Math.sin(item.swayPhase) * item.swayAmp
          )
        );

        // Collision check with basket
        const hitMargin = item.kind === 'mango' ? 6 : -4;
        const withinX = Math.abs(drawX - sim.basketX) <= halfBasket + hitMargin;
        const withinY =
          item.y + item.radius * 0.7 >= catchTop &&
          item.y - item.radius * 0.5 <= catchBottom;

        if (withinX && withinY) {
          sim.items.splice(i, 1);

          if (item.kind === 'mango') {
            sim.score += 1;
            sim.basketBounce = 1;
            emitParticles(drawX, catchTop, 'mango');
            sim.floatingTexts.push({
              x: drawX,
              y: catchTop - 10,
              text: '+1',
              color: '#B45309',
              life: 0,
              maxLife: 0.65,
            });
            soundEngine.playCatch(sim.score);
            callbacksRef.current.onScoreChange(sim.score);
          } else {
            sim.lives = Math.max(0, sim.lives - 1);
            sim.shakeTime = prefersReducedMotion ? 0 : 0.28;
            sim.hitFlash = 0.55;
            emitParticles(drawX, catchTop, 'bomb');
            sim.floatingTexts.push({
              x: drawX,
              y: catchTop - 12,
              text: '-1 Life',
              color: '#DC2626',
              life: 0,
              maxLife: 0.8,
            });
            callbacksRef.current.onLivesChange(sim.lives);

            if (sim.lives <= 0) {
              soundEngine.playGameOver();
              callbacksRef.current.onGameOver(sim.score);
            } else {
              soundEngine.playBomb();
            }
          }
          continue;
        }

        // Remove if fallen past ground
        if (item.y - item.radius > sim.height + 16) {
          sim.items.splice(i, 1);
        }
      }
    };

    const drawBackground = (w: number, h: number) => {
      // Sunlit tropical orchard sky
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, '#FFF8E7');
      skyGrad.addColorStop(0.68, '#F6ECD4');
      skyGrad.addColorStop(1, '#EADBB8');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Soft distant hills
      ctx.fillStyle = 'rgba(132, 169, 124, 0.22)';
      ctx.beginPath();
      ctx.moveTo(0, h - 55);
      ctx.quadraticCurveTo(w * 0.25, h - 105, w * 0.52, h - 68);
      ctx.quadraticCurveTo(w * 0.8, h - 32, w, h - 82);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Warm orchard ground strip
      const groundGrad = ctx.createLinearGradient(0, h - 26, 0, h);
      groundGrad.addColorStop(0, '#5E7C47');
      groundGrad.addColorStop(1, '#3E572E');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, h - 24, w, 24);

      // Subtle canopy leaves along top border
      ctx.fillStyle = '#2F4D36';
      const leafSpan = 56;
      const count = Math.ceil(w / leafSpan) + 2;
      for (let i = 0; i < count; i++) {
        const cx = i * leafSpan - 12;
        ctx.beginPath();
        ctx.arc(cx, -4, 28, 0, Math.PI);
        ctx.fill();
      }
    };

    const drawMango = (x: number, y: number, r: number, rot: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);

      // Drop shadow
      ctx.fillStyle = 'rgba(120, 53, 15, 0.14)';
      ctx.beginPath();
      ctx.ellipse(2, 4, r * 0.78, r * 0.98, 0.2, 0, Math.PI * 2);
      ctx.fill();

      // Iconic curved mango silhouette
      const mangoGrad = ctx.createLinearGradient(-r, -r, r, r);
      mangoGrad.addColorStop(0, '#FB7185');
      mangoGrad.addColorStop(0.32, '#F97316');
      mangoGrad.addColorStop(0.75, '#F59E0B');
      mangoGrad.addColorStop(1, '#FDE047');

      ctx.fillStyle = mangoGrad;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.95);
      ctx.bezierCurveTo(r * 0.95, -r * 0.88, r * 1.05, r * 0.25, r * 0.22, r * 0.95);
      ctx.bezierCurveTo(-r * 0.35, r * 1.15, -r * 0.92, r * 0.5, -r * 0.78, -r * 0.25);
      ctx.bezierCurveTo(-r * 0.68, -r * 0.75, -r * 0.28, -r * 0.98, 0, -r * 0.95);
      ctx.closePath();
      ctx.fill();

      // Subtle crisp outline
      ctx.strokeStyle = 'rgba(154, 52, 18, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Glossy highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.28, -r * 0.22, r * 0.16, r * 0.38, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Stem
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.quadraticCurveTo(2, -r * 1.22, 6, -r * 1.26);
      ctx.stroke();

      // Leaf
      ctx.fillStyle = '#4D7C0F';
      ctx.beginPath();
      ctx.ellipse(r * 0.36, -r * 1.05, r * 0.34, r * 0.15, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawBomb = (x: number, y: number, r: number, rot: number, time: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot * 0.4);

      // Subtle danger pulse ring so bombs read immediately
      const pulse = 0.5 + 0.5 * Math.sin(time * 9);
      ctx.fillStyle = `rgba(220, 38, 38, ${0.12 + pulse * 0.1})`;
      ctx.beginPath();
      ctx.arc(0, 2, r * 1.22, 0, Math.PI * 2);
      ctx.fill();

      // Bomb iron body
      const bombGrad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.15, 0, 0, r);
      bombGrad.addColorStop(0, '#52525B');
      bombGrad.addColorStop(0.5, '#27272A');
      bombGrad.addColorStop(1, '#09090B');

      ctx.fillStyle = bombGrad;
      ctx.beginPath();
      ctx.arc(0, 2, r * 0.88, 0, Math.PI * 2);
      ctx.fill();

      // Metallic highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -r * 0.22, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2);
      ctx.fill();

      // Danger X mark on bomb body (non-color-only affordance)
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-5, -2);
      ctx.lineTo(5, 8);
      ctx.moveTo(5, -2);
      ctx.lineTo(-5, 8);
      ctx.stroke();

      // Fuse cap
      ctx.fillStyle = '#3F3F46';
      ctx.fillRect(-5, -r * 0.94, 10, 5);

      // Fuse cord
      ctx.strokeStyle = '#A16207';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.94);
      ctx.quadraticCurveTo(6, -r * 1.28, 12, -r * 1.18);
      ctx.stroke();

      // Flickering spark
      const sparkR = 3.5 + Math.sin(time * 28) * 1.4;
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(12, -r * 1.18, sparkR + 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(12, -r * 1.18, sparkR * 0.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawBasket = (x: number, y: number, bw: number, bh: number, vx: number, bounce: number) => {
      ctx.save();
      ctx.translate(x, y);

      const tilt = Math.max(-0.1, Math.min(0.1, vx * 0.00018));
      ctx.rotate(tilt);

      const scaleY = 1 - bounce * 0.14;
      const scaleX = 1 + bounce * 0.09;
      ctx.scale(scaleX, scaleY);

      // Ground shadow
      ctx.fillStyle = 'rgba(30, 41, 23, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, bh * 0.65, bw * 0.44, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      const topHalf = bw / 2;
      const botHalf = bw * 0.36;
      const halfH = bh / 2;

      // Basket body trapezoid
      const bodyGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
      bodyGrad.addColorStop(0, '#D97706');
      bodyGrad.addColorStop(1, '#92400E');

      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(-topHalf, -halfH);
      ctx.lineTo(topHalf, -halfH);
      ctx.lineTo(botHalf, halfH);
      ctx.quadraticCurveTo(0, halfH + 6, -botHalf, halfH);
      ctx.closePath();
      ctx.fill();

      // Wicker weave lines
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.55)';
      ctx.lineWidth = 2;
      for (let row = -1; row <= 1; row++) {
        const ry = row * (bh * 0.24);
        const wAtY = topHalf - ((ry + halfH) / bh) * (topHalf - botHalf);
        ctx.beginPath();
        ctx.moveTo(-wAtY + 3, ry);
        ctx.lineTo(wAtY - 3, ry);
        ctx.stroke();
      }

      // Vertical ribs
      for (let col = -2; col <= 2; col++) {
        const tx = col * (topHalf * 0.36);
        const bx = col * (botHalf * 0.36);
        ctx.beginPath();
        ctx.moveTo(tx, -halfH + 4);
        ctx.lineTo(bx, halfH);
        ctx.stroke();
      }

      // Dark interior opening hint
      ctx.fillStyle = '#451A03';
      ctx.beginPath();
      ctx.ellipse(0, -halfH, topHalf - 2, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Braided top rim
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-topHalf - 4, -halfH - 5, bw + 8, 10, 5);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    };

    const render = () => {
      const sim = simRef.current;
      const w = sim.width;
      const h = sim.height;

      ctx.save();
      if (sim.shakeTime > 0) {
        const mag = sim.shakeTime * 22;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      drawBackground(w, h);

      // Falling items
      for (const item of sim.items) {
        const drawX = Math.max(
          item.radius + 6,
          Math.min(
            w - item.radius - 6,
            item.x + Math.sin(item.swayPhase) * item.swayAmp
          )
        );
        if (item.kind === 'mango') {
          drawMango(drawX, item.y, item.radius, item.rotation);
        } else {
          drawBomb(drawX, item.y, item.radius, item.rotation, sim.elapsed);
        }
      }

      // Basket
      const basketY = h - 46;
      drawBasket(
        sim.basketX,
        basketY,
        sim.basketWidth,
        sim.basketHeight,
        sim.basketVx,
        sim.basketBounce
      );

      // Particles
      for (const p of sim.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating score/life text
      for (const ft of sim.floatingTexts) {
        const alpha = 1 - ft.life / ft.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = '700 18px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // Bomb hit red vignette flash
      if (sim.hitFlash > 0) {
        ctx.fillStyle = `rgba(220, 38, 38, ${sim.hitFlash * 0.35})`;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.restore();
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      step(dt);
      render();

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
    };
  }, []);

  const updatePointerX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    simRef.current.pointerTargetX = clientX - rect.left;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (statusRef.current !== 'PLAYING') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    simRef.current.pointerActive = true;
    updatePointerX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (statusRef.current !== 'PLAYING') return;
    if (e.pointerType === 'touch' || e.buttons === 1 || simRef.current.pointerActive) {
      simRef.current.pointerActive = true;
      updatePointerX(e.clientX);
    }
  };

  const handlePointerUp = () => {
    simRef.current.pointerActive = false;
  };

  return (
    <div ref={containerRef} className="relative w-full h-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="block w-full h-full touch-none cursor-ew-resize"
        aria-label="Mango Catch game playfield"
      />
    </div>
  );
};
