/**
 * The cast. A hero's id is its place in this list. Saves refer to ids, so newcomers go at the end.
 */
export interface HeroDef {
  name: string;
  color: string;
  line: string;
  perk: string;
  effect: string;
  /** tier of the gun they hold in portraits */
  prop: number;
}

export const HEROES: HeroDef[] = [
  { name: 'Ace', color: '#ff4b3e', line: 'Point me at the biggest one.', perk: 'Crack Shot', effect: '+10% crit chance for Ace', prop: 7 },
  { name: 'Nova', color: '#17c3b2', line: 'Charged up and overqualified.', perk: 'Short Fuse', effect: 'Bomber blasts hit 50% harder', prop: 14 },
  { name: 'Brick', color: '#4fae3b', line: 'I am the cover.', perk: 'Human Wall', effect: 'Barricade takes 15% less damage', prop: 12 },
  { name: 'Byte', color: '#3f8cff', line: 'Beep. Loosely translated: run.', perk: 'Interceptor', effect: 'Shoots down one falling shell every 6 s', prop: 18 },
  { name: 'Vix', color: '#ff8a2a', line: 'You will not hear me coming.', perk: 'Big Game', effect: '+10% damage to bruisers and bosses', prop: 10 },
  { name: 'Sarge', color: '#b3b63c', line: 'Smile when it is over.', perk: 'Double Time', effect: 'The whole squad fires 8% faster', prop: 6 },
  { name: 'Raven', color: '#a87bff', line: 'Quiet. I am working.', perk: 'Cold Blood', effect: 'Critical hits do 15% more damage', prop: 10 },
  { name: 'Doc', color: '#6fd6ee', line: 'I patch you up. Then I shoot back.', perk: 'Triage', effect: 'Stunned heroes recover twice as fast', prop: 13 },
  { name: 'Wyatt', color: '#d99a4e', line: 'This road is closed.', perk: 'Bounty', effect: 'Villains drop 12% more gold', prop: 5 },
  { name: 'Kane', color: '#a9b4cf', line: 'Half man. No patience.', perk: 'Breaker', effect: 'Shields take 50% more damage', prop: 17 },
];

export const WHO = { ace: 0, nova: 1, brick: 2, byte: 3, vix: 4, sarge: 5, raven: 6, doc: 7, wyatt: 8, kane: 9 } as const;

/** Line-up of a new run, best gun first. They step up one by one as the rack fills. */
export const FIRST_SQUAD: number[] = [WHO.ace, WHO.sarge, WHO.nova, WHO.byte, WHO.raven];

/** The others join the bench when these bosses fall. */
export const RECRUITS: Array<{ hero: number; stage: number }> = [
  { hero: WHO.brick, stage: 10 },
  { hero: WHO.wyatt, stage: 20 },
  { hero: WHO.vix, stage: 30 },
  { hero: WHO.doc, stage: 40 },
  { hero: WHO.kane, stage: 50 },
];

/** How many of them a run that got this far has earned. */
export const recruitsBy = (maxStageReached: number) => RECRUITS.filter((r) => maxStageReached > r.stage).length;

/** Everyone who may stand in the line-up. */
export const rosterOf = (joined: number): number[] => [...FIRST_SQUAD, ...RECRUITS.slice(0, joined).map((r) => r.hero)];

/** A saved line-up, or the first one if it does not add up. */
export function checkSquad(saved: unknown, joined: number): number[] {
  const free = rosterOf(joined);
  const ok = Array.isArray(saved) && saved.length === FIRST_SQUAD.length && new Set(saved).size === saved.length && saved.every((id) => free.includes(id));
  return ok ? [...(saved as number[])] : [...FIRST_SQUAD];
}
