import { formatNumber, getGunStats } from './data';
import {
  BiomeDef,
  EnemyEntity,
  FloatingTextEntity,
  ParticleEntity,
  ProjectileEntity,
  TurretVisual,
} from './types';

export interface ArenaRenderState {
  width: number;
  height: number;
  time: number;
  biome: BiomeDef;
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  particles: ParticleEntity[];
  floatingTexts: FloatingTextEntity[];
  turrets: TurretVisual[];
  shakeX: number;
  shakeY: number;
  isBossStage: boolean;
  tapRipples: Array<{ x: number; y: number; life: number; maxLife: number }>;
  isTitleDemo: boolean;
}

export function getTurretAnchor(lane: number, width: number, height: number): { x: number; y: number } {
  const laneCount = 5;
  const padX = Math.max(46, width * 0.1);
  const usableW = Math.max(120, width - padX * 2);
  const x = padX + (usableW / (laneCount - 1)) * lane;
  const y = height - Math.max(48, height * 0.115);
  return { x, y };
}

export function renderArena(ctx: CanvasRenderingContext2D, state: ArenaRenderState) {
  const { width, height, time, biome, shakeX, shakeY } = state;
  if (width <= 0 || height <= 0) return;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // 1. Biome atmospheric backdrop
  drawBiomeBackground(ctx, width, height, time, biome, state.isBossStage);

  // 2. Tactical lane sightlines & floor deck
  drawTacticalFloor(ctx, width, height, biome, state.turrets);

  // 3. Enemies sorted back-to-front by y so perspective reads clearly
  const sortedEnemies = [...state.enemies].filter((e) => !e.dead).sort((a, b) => a.y - b.y);
  for (const enemy of sortedEnemies) {
    drawVillain(ctx, enemy, biome, width, height, time);
  }

  // 4. Tap ripples
  for (const ripple of state.tapRipples) {
    const p = 1 - ripple.life / ripple.maxLife;
    const r = 10 + p * 34;
    ctx.save();
    ctx.strokeStyle = `rgba(251, 191, 36, ${(1 - p) * 0.85})`;
    ctx.lineWidth = 2.5 * (1 - p * 0.5);
    ctx.beginPath();
    ctx.arc(ripple.x, ripple.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Projectiles & Rail beams
  drawProjectiles(ctx, state.projectiles);

  // 6. Particles
  drawParticles(ctx, state.particles);

  // 7. Deployed top-5 weapon turrets along bottom firing lanes
  drawTurrets(ctx, state.turrets, width, height, time);

  // 8. Floating combat text (damage, crit, gold, tap)
  drawFloatingTexts(ctx, state.floatingTexts);

  // Subtle vignette for comic depth
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    Math.min(width, height) * 0.28,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(5,8,15,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(-20, -20, width + 40, height + 40);

  ctx.restore();
}

function drawBiomeBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  biome: BiomeDef,
  isBossStage: boolean
) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, biome.bgTop);
  sky.addColorStop(0.55, biome.bgMid);
  sky.addColorStop(1, biome.bgBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(-20, -20, w + 40, h + 40);

  const horizonY = h * 0.36;

  // Ambient glow behind horizon (intensified subtly on Boss stages)
  const glowR = Math.max(w, h) * (isBossStage ? 0.56 : 0.44);
  const hGlow = ctx.createRadialGradient(w * 0.5, horizonY + 12, 10, w * 0.5, horizonY + 12, glowR);
  hGlow.addColorStop(0, isBossStage ? 'rgba(244,63,94,0.22)' : `${biome.horizonColor}26`);
  hGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hGlow;
  ctx.fillRect(0, 0, w, h);

  // Biome-specific silhouettes and environmental motion
  ctx.save();
  switch (biome.id) {
    case 1: {
      // Street Alley: skyline silhouettes, glowing windows, two warm street lamps
      ctx.fillStyle = '#090d19';
      const buildings = [
        [0, 0.16, 0.12],
        [0.11, 0.22, 0.1],
        [0.2, 0.13, 0.14],
        [0.33, 0.24, 0.11],
        [0.56, 0.2, 0.12],
        [0.67, 0.12, 0.14],
        [0.8, 0.2, 0.12],
        [0.9, 0.14, 0.12],
      ];
      for (const [bx, by, bw] of buildings) {
        ctx.fillRect(w * bx, h * by, w * bw + 1, horizonY - h * by + 40);
      }
      ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
      for (let i = 0; i < 14; i++) {
        const wx = ((i * 73) % 92) * 0.01 * w + 12;
        const wy = h * 0.19 + ((i * 29) % 14) * 0.01 * h;
        ctx.fillRect(wx, wy, 5, 7);
      }
      // Streetlamp cones
      for (const lx of [w * 0.18, w * 0.82]) {
        const cone = ctx.createRadialGradient(lx, horizonY - 18, 2, lx, horizonY + 40, 95);
        cone.addColorStop(0, 'rgba(253,224,71,0.22)');
        cone.addColorStop(1, 'rgba(253,224,71,0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.arc(lx, horizonY + 12, 95, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(lx - 3, horizonY - 40, 6, 95);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(lx, horizonY - 40, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 2: {
      // Bank Vault: giant circular steel vault door behind enemies
      const vx = w * 0.5;
      const vy = horizonY - 6;
      const vr = Math.min(w, h) * 0.22;
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.24)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(vx, vy, vr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(vx, vy, vr * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      // Rotating wheel spokes
      ctx.save();
      ctx.translate(vx, vy);
      ctx.rotate(time * 0.12);
      ctx.strokeStyle = 'rgba(148,163,184,0.28)';
      ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * vr * 0.65, Math.sin(a) * vr * 0.65);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
    case 3: {
      // Toxic Sewers: sewer arches + bubbling emerald sludge
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.18)';
      ctx.lineWidth = 14;
      for (const ax of [w * 0.22, w * 0.5, w * 0.78]) {
        ctx.beginPath();
        ctx.arc(ax, horizonY + 12, Math.min(w * 0.12, 74), Math.PI, 0);
        ctx.stroke();
      }
      for (let i = 0; i < 10; i++) {
        const bx = ((i * 117 + time * 8) % w);
        const by = horizonY + 8 + Math.sin(time * 2 + i) * 5;
        const br = 3 + ((i * 3) % 5);
        ctx.fillStyle = 'rgba(74, 222, 128, 0.24)';
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 4: {
      // Neon Rooftops: slanted rain streaks & neon horizon bars
      ctx.fillStyle = '#090b20';
      for (let i = 0; i < 10; i++) {
        const bw = w * (0.06 + (i % 3) * 0.04);
        const bh = h * (0.15 + ((i * 17) % 18) * 0.01);
        ctx.fillRect(i * (w * 0.105), horizonY - bh + 45, bw, bh);
      }
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 10);
      ctx.lineTo(w, horizonY + 10);
      ctx.stroke();
      // Rain streaks
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.16)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 24; i++) {
        const rx = ((i * 91 + time * 90) % (w + 60)) - 30;
        const ry = ((i * 67 + time * 320) % h);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + 18);
        ctx.stroke();
      }
      break;
    }
    case 5: {
      // Lava Foundry: volcanic ridges & rising embers
      ctx.fillStyle = '#1b0909';
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 40);
      ctx.lineTo(w * 0.18, horizonY - 46);
      ctx.lineTo(w * 0.36, horizonY + 18);
      ctx.lineTo(w * 0.56, horizonY - 62);
      ctx.lineTo(w * 0.78, horizonY + 12);
      ctx.lineTo(w, horizonY - 34);
      ctx.lineTo(w, horizonY + 60);
      ctx.lineTo(0, horizonY + 60);
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < 18; i++) {
        const ex = ((i * 83 + Math.sin(time + i) * 20) % w);
        const ey = h - ((time * (45 + (i % 5) * 14) + i * 71) % h);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(251,146,60,0.45)' : 'rgba(253,224,71,0.38)';
        ctx.beginPath();
        ctx.arc(ex, ey, 1.8 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 6: {
      // Frozen Lab: crystal spires & drifting snowfall
      ctx.fillStyle = 'rgba(125, 211, 252, 0.12)';
      for (let i = 0; i < 7; i++) {
        const px = w * (0.08 + i * 0.14);
        const ph = 40 + (i % 3) * 32;
        ctx.beginPath();
        ctx.moveTo(px - 22, horizonY + 38);
        ctx.lineTo(px, horizonY + 38 - ph);
        ctx.lineTo(px + 22, horizonY + 38);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(224, 242, 254, 0.42)';
      for (let i = 0; i < 22; i++) {
        const sx = (i * 61 + Math.sin(time * 0.8 + i) * 26 + w) % w;
        const sy = (i * 53 + time * (26 + (i % 4) * 10)) % h;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.5 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 7: {
      // Sky Fortress: sweeping cloud bands
      ctx.fillStyle = 'rgba(244, 63, 94, 0.08)';
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 210 + time * 18) % (w + 180)) - 90;
        const cy = h * (0.14 + (i % 3) * 0.08);
        ctx.beginPath();
        ctx.ellipse(cx, cy, 85, 22, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 8: {
      // Desert Citadel: twin pyramids & golden dust
      ctx.fillStyle = 'rgba(120, 53, 15, 0.55)';
      ctx.beginPath();
      ctx.moveTo(w * 0.08, horizonY + 42);
      ctx.lineTo(w * 0.28, horizonY - 64);
      ctx.lineTo(w * 0.48, horizonY + 42);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w * 0.52, horizonY + 42);
      ctx.lineTo(w * 0.72, horizonY - 50);
      ctx.lineTo(w * 0.92, horizonY + 42);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 9: {
      // Orbital Station: crisp starfield & curved planet limb
      ctx.fillStyle = 'rgba(233, 213, 255, 0.55)';
      for (let i = 0; i < 36; i++) {
        const sx = (i * 97) % w;
        const sy = (i * 47) % (h * 0.65);
        const tw = 0.5 + 0.5 * Math.sin(time * 2.2 + i);
        ctx.globalAlpha = 0.25 + tw * 0.55;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.95, Math.min(w, h) * 0.85, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      break;
    }
    case 10: {
      // Doomsday Core: giant rotating reactor ring
      ctx.save();
      ctx.translate(w * 0.5, horizonY - 2);
      ctx.rotate(time * 0.28);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.32)';
      ctx.lineWidth = 5;
      ctx.setLineDash([18, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) * 0.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.rotate(-time * 0.52);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) * 0.17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }
  }
  ctx.restore();

  // Ground horizon divider
  const deckY = h * 0.42;
  const floorGrad = ctx.createLinearGradient(0, deckY, 0, h);
  floorGrad.addColorStop(0, 'rgba(9, 13, 22, 0.55)');
  floorGrad.addColorStop(1, 'rgba(9, 13, 22, 0.9)');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(-20, deckY, w + 40, h - deckY + 20);

  ctx.strokeStyle = `${biome.accentColor}44`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, deckY);
  ctx.lineTo(w, deckY);
  ctx.stroke();
}

function drawTacticalFloor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  biome: BiomeDef,
  turrets: TurretVisual[]
) {
  const deckY = h * 0.42;
  ctx.save();
  // Subtle perspective grid lines leading from the 5 firing lanes
  ctx.strokeStyle = `${biome.accentColor}16`;
  ctx.lineWidth = 1;
  for (let lane = 0; lane < 5; lane++) {
    const anchor = getTurretAnchor(lane, w, h);
    const topX = w * 0.5 + (anchor.x - w * 0.5) * 0.55;
    ctx.beginPath();
    ctx.moveTo(topX, deckY);
    ctx.lineTo(anchor.x, h);
    ctx.stroke();
  }

  // Horizontal range bands
  for (let r = 1; r <= 3; r++) {
    const ry = deckY + ((h - deckY) * r) / 4;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(w, ry);
    ctx.stroke();
  }

  // Bottom barricade shelf for the 5 deployed weapons
  const railY = h - Math.max(76, h * 0.165);
  ctx.fillStyle = 'rgba(11, 17, 30, 0.72)';
  ctx.fillRect(0, railY + 26, w, h - railY);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, railY + 26);
  ctx.lineTo(w, railY + 26);
  ctx.stroke();

  // Active lane slot pads
  for (let lane = 0; lane < 5; lane++) {
    const anchor = getTurretAnchor(lane, w, h);
    const active = turrets.find((t) => t.lane === lane);
    ctx.fillStyle = active ? 'rgba(56, 189, 248, 0.12)' : 'rgba(148, 163, 184, 0.04)';
    ctx.strokeStyle = active ? `${getGunStats(active.tier).color}99` : 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(anchor.x, anchor.y + 8, 28, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawVillain(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyEntity,
  biome: BiomeDef,
  w: number,
  h: number,
  time: number
) {
  const px = enemy.x * w;
  const py = enemy.y * h;
  const scaleBase = Math.min(w, h) / 560;
  const r = enemy.radius * Math.max(0.75, Math.min(1.28, scaleBase));
  const isBoss = enemy.kind === 'boss';
  const isElite = enemy.kind === 'elite';
  const isHit = enemy.hitFlashTimer > 0;

  // Squash-and-stretch on impact + idle march bob
  const bob = Math.sin(time * (isBoss ? 2.6 : 4.2) + enemy.wobblePhase) * (isBoss ? 4 : 3);
  const sq = enemy.squashTimer > 0 ? enemy.squashTimer / 0.11 : 0;
  const scaleX = 1 + sq * 0.18;
  const scaleY = 1 - sq * 0.15;

  ctx.save();
  ctx.translate(px, py + bob);

  // Drop shadow on ground
  ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.92 - bob * 0.5, r * 0.85, r * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boss/Elite aura ring on ground
  if (isBoss) {
    const pulse = 0.7 + 0.3 * Math.sin(time * 5);
    ctx.strokeStyle = `rgba(244, 63, 94, ${0.42 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.92 - bob * 0.5, r * 1.18, r * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (isElite) {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.92 - bob * 0.5, r * 1.0, r * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.scale(scaleX, scaleY);

  // Supreme Overlord rotating golden halo behind head
  if (biome.headgear === 'omegaHalo' && isBoss) {
    ctx.save();
    ctx.translate(0, -r * 0.36);
    ctx.rotate(time * 0.9);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  const primary = isHit ? '#ffffff' : isBoss ? biome.bossPrimary : biome.villainPrimary;
  const secondary = isHit ? '#f8fafc' : biome.villainSecondary;
  const accent = isHit ? '#ffffff' : isBoss ? biome.bossAccent : biome.villainVisor;
  const ink = '#090d16';

  // Cape for bosses/elites
  if (isBoss || isElite) {
    const flap = Math.sin(time * 5 + enemy.wobblePhase) * 6;
    ctx.fillStyle = isHit ? '#e2e8f0' : biome.bossAccent;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.05);
    ctx.lineTo(-r * 0.92 - flap, r * 0.85);
    ctx.lineTo(r * 0.92 + flap, r * 0.85);
    ctx.lineTo(r * 0.62, r * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Coat / Torso (comic rounded trapezoid)
  ctx.fillStyle = primary;
  ctx.strokeStyle = ink;
  ctx.lineWidth = isBoss ? 4 : 3;
  ctx.beginPath();
  ctx.moveTo(-r * 0.56, r * 0.06);
  ctx.quadraticCurveTo(0, -r * 0.14, r * 0.56, r * 0.06);
  ctx.lineTo(r * 0.72, r * 0.84);
  ctx.quadraticCurveTo(0, r * 0.96, -r * 0.72, r * 0.84);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Coat collar / tie detail
  if (!isHit) {
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(-r * 0.24, r * 0.1);
    ctx.lineTo(0, r * 0.55);
    ctx.lineTo(r * 0.24, r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-r * 0.07, r * 0.14);
    ctx.lineTo(r * 0.07, r * 0.14);
    ctx.lineTo(0, r * 0.44);
    ctx.closePath();
    ctx.fill();
  }

  // Head
  const headY = -r * 0.28;
  const headR = r * 0.46;
  ctx.fillStyle = isHit ? '#ffffff' : biome.id === 3 ? '#6ee7b7' : biome.id === 6 ? '#dbeafe' : '#cbd5e1';
  ctx.strokeStyle = ink;
  ctx.lineWidth = isBoss ? 4 : 3;
  ctx.beginPath();
  ctx.arc(0, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Expressive Face: Hit reaction (X eyes + O mouth) vs Menacing (glowing eyes + angry brows + smirk)
  if (isHit) {
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = Math.max(2.5, r * 0.07);
    ctx.lineCap = 'round';
    // Left X eye
    ctx.beginPath();
    ctx.moveTo(-headR * 0.52, headY - headR * 0.2);
    ctx.lineTo(-headR * 0.2, headY + headR * 0.12);
    ctx.moveTo(-headR * 0.2, headY - headR * 0.2);
    ctx.lineTo(-headR * 0.52, headY + headR * 0.12);
    // Right X eye
    ctx.moveTo(headR * 0.2, headY - headR * 0.2);
    ctx.lineTo(headR * 0.52, headY + headR * 0.12);
    ctx.moveTo(headR * 0.52, headY - headR * 0.2);
    ctx.lineTo(headR * 0.2, headY + headR * 0.12);
    ctx.stroke();
    // Shocked O mouth
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.ellipse(0, headY + headR * 0.42, headR * 0.2, headR * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Glowing villain eyes
    if (biome.headgear === 'visorHelmet' || biome.headgear === 'ninjaHood' || biome.headgear === 'voidHood') {
      // Sleek tactical glowing visor strip
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-headR * 0.72, headY - headR * 0.24, headR * 1.44, headR * 0.34);
      ctx.fillStyle = accent;
      ctx.fillRect(-headR * 0.62, headY - headR * 0.16, headR * 1.24, headR * 0.18);
    } else if (biome.headgear === 'gasMask') {
      // Dual round neon goggles + filter snout
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(-headR * 0.36, headY - headR * 0.06, headR * 0.26, 0, Math.PI * 2);
      ctx.arc(headR * 0.36, headY - headR * 0.06, headR * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(-headR * 0.36, headY - headR * 0.06, headR * 0.18, 0, Math.PI * 2);
      ctx.arc(headR * 0.36, headY - headR * 0.06, headR * 0.18, 0, Math.PI * 2);
      ctx.fill();
      // Filter respirator
      ctx.fillStyle = '#1f2937';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, headY + headR * 0.42, headR * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(-headR * 0.35, headY - headR * 0.04, headR * 0.15, 0, Math.PI * 2);
      ctx.arc(headR * 0.35, headY - headR * 0.04, headR * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Angry angled eyebrows
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(2.5, r * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-headR * 0.58, headY - headR * 0.32);
    ctx.lineTo(-headR * 0.14, headY - headR * 0.18);
    ctx.moveTo(headR * 0.58, headY - headR * 0.32);
    ctx.lineTo(headR * 0.14, headY - headR * 0.18);
    ctx.stroke();

    // Smirk (when not gasMask)
    if (biome.headgear !== 'gasMask') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(2, r * 0.055);
      ctx.beginPath();
      ctx.moveTo(-headR * 0.28, headY + headR * 0.42);
      ctx.quadraticCurveTo(0, headY + headR * 0.52, headR * 0.32, headY + headR * 0.3);
      ctx.stroke();
    }
  }

  // Distinct Biome Headgear
  if (!isHit) {
    drawHeadgear(ctx, biome, headY, headR, isBoss, accent, ink);
  }

  ctx.restore();

  // Compact HP bar above minions/elites (Boss uses the big dedicated top HUD bar!)
  if (!isBoss && enemy.hp < enemy.maxHp) {
    const bw = Math.max(36, r * 1.45);
    const bh = 6;
    const bx = px - bw / 2;
    const by = py - r * 1.2 + bob;
    const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
    ctx.fillStyle = 'rgba(9, 13, 22, 0.85)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = isElite ? '#f59e0b' : '#f43f5e';
    ctx.fillRect(bx, by, bw * ratio, bh);
  } else if (isElite) {
    ctx.save();
    ctx.font = '700 10px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('ELITE', px, py - r * 1.24 + bob);
    ctx.restore();
  }
}

function drawHeadgear(
  ctx: CanvasRenderingContext2D,
  biome: BiomeDef,
  headY: number,
  headR: number,
  isBoss: boolean,
  accent: string,
  ink: string
) {
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = isBoss ? 3.5 : 2.5;
  ctx.lineJoin = 'round';

  switch (biome.headgear) {
    case 'fedora': {
      ctx.fillStyle = isBoss ? '#0f172a' : '#1e293b';
      // Brim
      ctx.beginPath();
      ctx.ellipse(0, headY - headR * 0.56, headR * 1.22, headR * 0.24, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Crown
      ctx.beginPath();
      ctx.moveTo(-headR * 0.72, headY - headR * 0.58);
      ctx.lineTo(-headR * 0.5, headY - headR * 1.26);
      ctx.lineTo(headR * 0.44, headY - headR * 1.18);
      ctx.lineTo(headR * 0.72, headY - headR * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Hat band
      ctx.fillStyle = accent;
      ctx.fillRect(-headR * 0.64, headY - headR * 0.74, headR * 1.28, headR * 0.16);
      break;
    }
    case 'visorHelmet': {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(0, headY - headR * 0.18, headR * 1.05, Math.PI * 0.95, Math.PI * 2.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(-headR * 0.2, headY - headR * 1.22, headR * 0.4, headR * 0.34);
      break;
    }
    case 'gasMask': {
      // Ribbed top helmet cap
      ctx.fillStyle = '#14532d';
      ctx.beginPath();
      ctx.arc(0, headY - headR * 0.32, headR * 0.98, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'ninjaHood': {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-headR * 1.05, headY + headR * 0.2);
      ctx.quadraticCurveTo(0, headY - headR * 1.5, headR * 1.05, headY + headR * 0.2);
      ctx.lineTo(headR * 0.85, headY - headR * 0.3);
      ctx.lineTo(-headR * 0.85, headY - headR * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Headband tail
      ctx.fillStyle = accent;
      ctx.fillRect(-headR * 0.88, headY - headR * 0.48, headR * 1.76, headR * 0.16);
      break;
    }
    case 'magmaHorns': {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-headR * 0.62, headY - headR * 0.6);
      ctx.lineTo(-headR * 1.2, headY - headR * 1.55);
      ctx.lineTo(-headR * 0.25, headY - headR * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(headR * 0.62, headY - headR * 0.6);
      ctx.lineTo(headR * 1.2, headY - headR * 1.55);
      ctx.lineTo(headR * 0.25, headY - headR * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'iceCrown': {
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.moveTo(-headR * 0.8, headY - headR * 0.56);
      ctx.lineTo(-headR * 0.9, headY - headR * 1.25);
      ctx.lineTo(-headR * 0.38, headY - headR * 0.92);
      ctx.lineTo(0, headY - headR * 1.52);
      ctx.lineTo(headR * 0.38, headY - headR * 0.92);
      ctx.lineTo(headR * 0.9, headY - headR * 1.25);
      ctx.lineTo(headR * 0.8, headY - headR * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'pirateTricorn': {
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.moveTo(-headR * 1.35, headY - headR * 0.52);
      ctx.lineTo(0, headY - headR * 1.48);
      ctx.lineTo(headR * 1.35, headY - headR * 0.52);
      ctx.quadraticCurveTo(0, headY - headR * 0.38, -headR * 1.35, headY - headR * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, headY - headR * 0.88, headR * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'desertCrown': {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(-headR * 0.78, headY - headR * 0.55);
      ctx.lineTo(-headR * 0.78, headY - headR * 1.18);
      ctx.lineTo(-headR * 0.28, headY - headR * 0.85);
      ctx.lineTo(0, headY - headR * 1.38);
      ctx.lineTo(headR * 0.28, headY - headR * 0.85);
      ctx.lineTo(headR * 0.78, headY - headR * 1.18);
      ctx.lineTo(headR * 0.78, headY - headR * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'voidHood': {
      ctx.fillStyle = '#3b0764';
      ctx.beginPath();
      ctx.moveTo(-headR * 1.12, headY + headR * 0.2);
      ctx.lineTo(0, headY - headR * 1.62);
      ctx.lineTo(headR * 1.12, headY + headR * 0.2);
      ctx.lineTo(headR * 0.85, headY - headR * 0.45);
      ctx.lineTo(-headR * 0.85, headY - headR * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'omegaHalo': {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(-headR * 0.68, headY - headR * 0.58);
      ctx.lineTo(-headR * 1.25, headY - headR * 1.62);
      ctx.lineTo(-headR * 0.28, headY - headR * 0.92);
      ctx.lineTo(0, headY - headR * 1.48);
      ctx.lineTo(headR * 0.28, headY - headR * 0.92);
      ctx.lineTo(headR * 1.25, headY - headR * 1.62);
      ctx.lineTo(headR * 0.68, headY - headR * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

function drawTurrets(
  ctx: CanvasRenderingContext2D,
  turrets: TurretVisual[],
  w: number,
  h: number,
  time: number
) {
  for (const turret of turrets) {
    const anchor = getTurretAnchor(turret.lane, w, h);
    const stats = getGunStats(turret.tier);
    const kick = turret.recoil * 11;

    ctx.save();
    ctx.translate(anchor.x, anchor.y);

    // Base pedestal
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = stats.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 6, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotating gun barrel aiming at enemy
    ctx.save();
    ctx.rotate(turret.angle);
    ctx.translate(0, kick);

    // Outer glow for higher tiers
    if (turret.tier >= 5) {
      ctx.shadowColor = stats.color;
      ctx.shadowBlur = Math.min(18, 6 + turret.tier * 0.5);
    }

    // Gun body & style silhouette
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;

    if (stats.style === 'spread') {
      // Wide shotgun barrel
      ctx.fillRect(-10, -28, 20, 26);
      ctx.strokeRect(-10, -28, 20, 26);
      ctx.fillStyle = stats.color;
      ctx.fillRect(-8, -22, 16, 8);
    } else if (stats.style === 'rail') {
      // Twin magnetic rails + glowing core
      ctx.fillRect(-11, -36, 6, 36);
      ctx.fillRect(5, -36, 6, 36);
      ctx.strokeRect(-11, -36, 6, 36);
      ctx.strokeRect(5, -36, 6, 36);
      ctx.fillStyle = stats.accent;
      ctx.fillRect(-3, -34, 6, 26);
    } else if (stats.style === 'burst') {
      // Twin-linked tactical rifle barrels
      ctx.fillRect(-9, -32, 18, 30);
      ctx.strokeRect(-9, -32, 18, 30);
      ctx.fillStyle = stats.color;
      ctx.fillRect(-6, -34, 4, 16);
      ctx.fillRect(2, -34, 4, 16);
    } else {
      // Crisp sidearm/sniper barrel
      ctx.fillRect(-7, -30, 14, 28);
      ctx.strokeRect(-7, -30, 14, 28);
      ctx.fillStyle = stats.color;
      ctx.fillRect(-4, -22, 8, 12);
    }

    ctx.shadowBlur = 0;

    // Muzzle flash
    if (turret.muzzleFlash > 0) {
      const f = turret.muzzleFlash;
      ctx.fillStyle = stats.accent;
      ctx.globalAlpha = Math.min(1, f * 1.4);
      ctx.beginPath();
      const my = stats.style === 'rail' ? -38 : -32;
      ctx.arc(0, my, 9 + f * 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, my, 4 + f * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // Small crisp tier label underneath pedestal
    ctx.fillStyle = '#090d16';
    ctx.strokeStyle = stats.color;
    ctx.lineWidth = 1.5;
    const pillW = 36;
    const pillH = 15;
    ctx.beginPath();
    ctx.roundRect(-pillW / 2, 16, pillW, pillH, 4);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(`T${turret.tier}`, 0, 24);

    // Subtle idle tier pulse for T10+
    if (turret.tier >= 10) {
      const p = 0.5 + 0.5 * Math.sin(time * 6 + turret.lane);
      ctx.strokeStyle = `${stats.accent}${Math.floor(40 + p * 60).toString(16).padStart(2, '0')}`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 6, 21 + p * 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: ProjectileEntity[]) {
  for (const p of projectiles) {
    ctx.save();
    if (p.isRail) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 8 * alpha;
      ctx.globalAlpha = alpha * 0.65;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.startX, p.startY);
      ctx.lineTo(p.targetX, p.targetY);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6 * alpha;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(p.startX, p.startY);
      ctx.lineTo(p.targetX, p.targetY);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    const angle = Math.atan2(p.vy, p.vx);
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    const len = p.style === 'spread' ? 10 : p.style === 'burst' ? 16 : 14;
    const thick = p.isCrit ? 4.5 : 3.2;

    // Glow tail
    ctx.fillStyle = p.color;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.roundRect(-len * 1.4, -thick * 1.1, len * 1.8, thick * 2.2, 4);
    ctx.fill();

    // Hot core
    ctx.globalAlpha = 1;
    ctx.fillStyle = p.isCrit ? '#fef08a' : p.accent;
    ctx.beginPath();
    ctx.roundRect(-len * 0.7, -thick * 0.6, len * 1.1, thick * 1.2, 3);
    ctx.fill();
    ctx.restore();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: ParticleEntity[]) {
  for (const pt of particles) {
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    if (pt.shape === 'ring') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 2.5 * a;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1.8 - a * 0.8), 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.shape === 'diamond') {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = pt.color;
      const s = pt.size * a;
      ctx.fillRect(-s / 2, -s / 2, s, s);
    } else if (pt.shape === 'spark') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.vx * 0.03, pt.y - pt.vy * 0.03);
      ctx.stroke();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingTextEntity[]) {
  for (const ft of texts) {
    const ratio = Math.max(0, ft.life / ft.maxLife);
    const pop = ratio > 0.8 ? 1 + (ratio - 0.8) * 1.4 : 1;
    ctx.save();
    ctx.globalAlpha = Math.min(1, ratio * 1.5);
    ctx.translate(ft.x, ft.y);
    ctx.scale(ft.scale * pop, ft.scale * pop);
    ctx.font = ft.isCrit
      ? '800 18px "Barlow Condensed", sans-serif'
      : '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#090d16';
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, 0, 0);
    ctx.restore();
  }
}

export function formatDamageLabel(amount: number, isCrit: boolean): string {
  return isCrit ? `${formatNumber(amount)}!` : formatNumber(amount);
}
