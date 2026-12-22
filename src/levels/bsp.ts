/**
 * Binary space partitioning. Cuts the plan in two, cuts the halves in two, and so on until the
 * pieces are room-sized. Every cut remembers where it ran, so that the two sides can be joined by a
 * door and the whole building hangs together.
 */
import { between } from './rng';
import type { Rng } from './rng';

export interface Room {
  c: number;
  r: number;
  w: number;
  h: number;
}

/** A dividing line: along column `at` when upright, along row `at` when it runs across. */
export interface Cut {
  upright: boolean;
  at: number;
  from: number;
  to: number;
}

export interface CutRules {
  /** smallest room, wall not included */
  minW: number;
  minH: number;
  /** rooms longer than this are always cut again */
  maxH: number;
  /** chance to stop early with a bigger room */
  stop: number;
}

export function partition(cols: number, rows: number, rnd: Rng, rules: CutRules): { rooms: Room[]; cuts: Cut[] } {
  const rooms: Room[] = [];
  const cuts: Cut[] = [];
  const split = (room: Room) => {
    const canUp = room.w >= rules.minW * 2 + 1;
    const canAcross = room.h >= rules.minH * 2 + 1;
    const long = room.h > rules.maxH;
    if ((!canUp && !canAcross) || (!long && rnd() < rules.stop)) {
      rooms.push(room);
      return;
    }
    // Long pieces are cut across, wide ones upright, everything in between by coin toss.
    const upright = canUp && !(long && canAcross) && (!canAcross || rnd() < room.w / (room.w + room.h * 0.7));
    if (upright) {
      const at = room.c + between(rnd, rules.minW, room.w - rules.minW - 1);
      cuts.push({ upright, at, from: room.r, to: room.r + room.h - 1 });
      split({ c: room.c, r: room.r, w: at - room.c, h: room.h });
      split({ c: at + 1, r: room.r, w: room.c + room.w - at - 1, h: room.h });
    } else {
      const at = room.r + between(rnd, rules.minH, room.h - rules.minH - 1);
      cuts.push({ upright, at, from: room.c, to: room.c + room.w - 1 });
      split({ c: room.c, r: room.r, w: room.w, h: at - room.r });
      split({ c: room.c, r: at + 1, w: room.w, h: room.r + room.h - at - 1 });
    }
  };
  split({ c: 0, r: 0, w: cols, h: rows });
  return { rooms, cuts };
}
