/**
 * Cellular automata. Starts from random noise and lets every cell look at its eight neighbours a few
 * times over: in rocky company it turns to rock, in open company it opens up. The static melts into
 * caves, coastlines or boulders, depending on the numbers.
 */
import type { Rng } from './rng';

export interface CaveRules {
  /** share of rock in the noise at the start */
  fill: number;
  steps: number;
  /** rocky neighbours an open cell needs to turn into rock, and rock needs to stay rock */
  birth: number;
  survive: number;
  /** the world outside the map counts as rock, which closes the sides */
  walled?: boolean;
}

/** 1 is rock, 0 is open. */
export function caves(cols: number, rows: number, rnd: Rng, rules: CaveRules): Uint8Array {
  let now = Uint8Array.from({ length: cols * rows }, () => (rnd() < rules.fill ? 1 : 0));
  for (let step = 0; step < rules.steps; step++) {
    const next = new Uint8Array(now.length);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let n = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const x = c + dc;
            const y = r + dr;
            if (x < 0 || x >= cols) n += rules.walled ? 1 : 0;
            else if (y >= 0 && y < rows) n += now[y * cols + x];
          }
        }
        const i = r * cols + c;
        next[i] = n >= (now[i] ? rules.survive : rules.birth) ? 1 : 0;
      }
    }
    now = next;
  }
  return now;
}
