/**
 * L-systems. A short word grows by replacing every letter according to a few rules, all at once, and
 * a turtle then reads the word as drawing instructions. The same trick draws the river deltas, hedges
 * and road networks of the maps and the plants along the road.
 *
 *   F  walk and draw        +  turn left        [  remember this spot
 *   f  walk only            -  turn right       ]  go back to it
 *   !  get thinner          *  leaf or blossom
 */
import { weighted } from './rng';
import type { Rng } from './rng';

/** What a letter turns into. With several choices each branch of the plant can grow differently. */
export type Rules = Record<string, string | Array<[weight: number, word: string]>>;

export function rewrite(axiom: string, rules: Rules, rounds: number, rnd: Rng, limit = 4000): string {
  let word = axiom;
  for (let n = 0; n < rounds && word.length < limit; n++) {
    let next = '';
    for (const letter of word) {
      const rule = rules[letter];
      if (rule === undefined) next += letter;
      else if (typeof rule === 'string') next += rule;
      else next += rule[weighted(rnd, rule.map((r) => r[0]))][1];
    }
    word = next;
  }
  return word;
}

/** Sixteen compass points, written out because sin and cos differ a little between browsers. */
const A = 0.9238795325112867;
const B = 0.3826834323650898;
const C = 0.7071067811865476;
const COMPASS = [
  [0, 1], [B, A], [C, C], [A, B], [1, 0], [A, -B], [C, -C], [B, -A],
  [0, -1], [-B, -A], [-C, -C], [-A, -B], [-1, 0], [-A, B], [-C, C], [-B, A],
];

export interface Twig {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** how many times the branch has forked or thinned */
  depth: number;
  leaf: boolean;
}

export interface Turtle {
  x: number;
  y: number;
  /** compass point 0..15; 0 looks along +y */
  heading: number;
  step: number;
  /** compass points per turn */
  turn: number;
}

export function trace(word: string, start: Turtle): Twig[] {
  const twigs: Twig[] = [];
  const stack: Array<[number, number, number, number]> = [];
  let { x, y, heading } = start;
  let depth = 0;
  for (const letter of word) {
    if (letter === 'F' || letter === 'f') {
      const [dx, dy] = COMPASS[heading];
      const nx = x + dx * start.step;
      const ny = y + dy * start.step;
      if (letter === 'F') twigs.push({ x0: x, y0: y, x1: nx, y1: ny, depth, leaf: false });
      x = nx;
      y = ny;
    } else if (letter === '+') heading = (heading + start.turn) & 15;
    else if (letter === '-') heading = (heading - start.turn) & 15;
    else if (letter === '!') depth += 1;
    else if (letter === '*') twigs.push({ x0: x, y0: y, x1: x, y1: y, depth, leaf: true });
    else if (letter === '[') stack.push([x, y, heading, depth]);
    else if (letter === ']' && stack.length) [x, y, heading, depth] = stack.pop()!;
  }
  return twigs;
}
