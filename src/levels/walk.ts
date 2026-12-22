/**
 * The drunkard's walk. Everything starts solid; walkers stagger from the far end towards the squad
 * and dig out every cell they step on. Little drift makes wide pits, a lot of it makes tunnels.
 */
import type { Rng } from './rng';

export interface WalkRules {
  walkers: number;
  /** chance that a step heads for the exit instead of anywhere */
  drift: number;
  /** chance to keep the direction of the last step */
  stride: number;
  /** cells dug around the walker: 1 is a crawlspace, 2 a tunnel */
  brush: number;
  /** chance per step to dig out a whole pit, and its radius */
  pits?: number;
  pitSize?: number;
}

/** 1 is dug out, 0 is solid. */
export function wander(cols: number, rows: number, rnd: Rng, rules: WalkRules): Uint8Array {
  const dug = new Uint8Array(cols * rows);
  const dig = (c: number, r: number) => {
    if (c >= 0 && c < cols && r >= 0 && r < rows) dug[r * cols + c] = 1;
  };
  const STEPS = [[0, -1], [1, 0], [-1, 0], [0, 1]];
  for (let w = 0; w < rules.walkers; w++) {
    const span = cols - rules.brush;
    let c = Math.round(((w + 0.5) / rules.walkers) * span + (rnd() - 0.5) * 3);
    c = Math.max(0, Math.min(span, c));
    let r = rows - 1;
    let dir = 0;
    // The cap only matters for a very drunk walker.
    for (let n = 0; n < rows * 14 && r >= 0; n++) {
      for (let dc = 0; dc < rules.brush; dc++) for (let dr = 0; dr < rules.brush; dr++) dig(c + dc, r + dr);
      if (rules.pits && rnd() < rules.pits) {
        const size = rules.pitSize ?? 2;
        for (let dr = -size; dr <= size; dr++) for (let dc = -size; dc <= size; dc++) if (dr * dr + dc * dc <= size * size + 1) dig(c + dc, r + dr);
      }
      if (rnd() >= rules.stride) dir = rnd() < rules.drift ? 0 : Math.floor(rnd() * 4);
      const [dc, dr] = STEPS[dir];
      if (c + dc < 0 || c + dc > span) dir = 0;
      else c += dc;
      r = Math.min(rows - 1, r + dr);
    }
    // One that gave up is walked to the door.
    for (; r >= 0; r--) for (let dc = 0; dc < rules.brush; dc++) dig(c + dc, r);
  }
  return dug;
}
