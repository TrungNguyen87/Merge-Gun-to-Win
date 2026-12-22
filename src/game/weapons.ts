import type { FireStyle } from './types';

/**
 * One entry per named weapon. The fire style always matches what the gun looks and sounds like,
 * so a "Railgun" really is a rail and a "Scattergun" really scatters.
 */
export interface WeaponDef {
  name: string;
  style: FireStyle;
  /** One line shown when the gun is first unlocked. */
  blurb: string;
  /** Card / rarity colour, also used for tracers. */
  color: string;
  /** Bright companion used for highlights and energy. */
  accent: string;
  /** Volleys per second. */
  rate: number;
  /** Rounds per volley. */
  count: number;
}

export const WEAPONS: WeaponDef[] = [
  { name: 'Scout Pistol', style: 'single', blurb: 'Every legend starts small.', color: '#8fa6c4', accent: '#e4eefc', rate: 1.8, count: 1 },
  { name: 'Heavy Sidearm', style: 'single', blurb: 'Six chambers. Six arguments.', color: '#3db2ff', accent: '#c9ecff', rate: 1.45, count: 1 },
  { name: 'Compact SMG', style: 'auto', blurb: 'Small gun, big mouth.', color: '#37c66b', accent: '#c8f7d4', rate: 5, count: 1 },
  { name: 'Tactical Burst', style: 'burst', blurb: 'Three rounds, one target.', color: '#ffc928', accent: '#fff0b8', rate: 1.35, count: 3 },
  { name: 'Riot Shotgun', style: 'spread', blurb: 'Clears a room. Or a street.', color: '#ff5a4a', accent: '#ffd0c8', rate: 1.05, count: 5 },
  { name: 'Enforcer Carbine', style: 'auto', blurb: 'Never argues, never jams.', color: '#9b6bff', accent: '#e2d4ff', rate: 5.4, count: 1 },
  { name: 'Vector SMG', style: 'auto', blurb: 'More bullets than second thoughts.', color: '#16c7b7', accent: '#c4fff6', rate: 7, count: 1 },
  { name: 'Longbow Rifle', style: 'rail', blurb: 'Pierces everyone in the line.', color: '#ff8a2a', accent: '#ffdcb8', rate: 0.95, count: 1 },
  { name: 'Striker Scatter', style: 'spread', blurb: 'Triple barrel, triple trouble.', color: '#ff5fa8', accent: '#ffd3e8', rate: 1.2, count: 6 },
  { name: 'Apex Sniper', style: 'rail', blurb: 'One shot. Whole queue.', color: '#4a6dff', accent: '#d0daff', rate: 0.75, count: 1 },
  { name: 'Viper Dual-Burst', style: 'burst', blurb: 'Two heads bite faster than one.', color: '#4fce3d', accent: '#e0ffb8', rate: 1.7, count: 4 },
  { name: 'Shredder Minigun', style: 'auto', blurb: 'Spins up. Never spins down.', color: '#46a8e8', accent: '#d2f0ff', rate: 9, count: 1 },
  { name: 'Ion Repeater', style: 'burst', blurb: 'Charged bolts in threes.', color: '#1fd67f', accent: '#d2ffe6', rate: 1.8, count: 3 },
  { name: 'Arc Shotgun', style: 'arc', blurb: 'Lightning that jumps between villains.', color: '#ffd21f', accent: '#fff9c9', rate: 1.6, count: 1 },
  { name: 'Magnet Railgun', style: 'rail', blurb: 'Opposites attract. Violently.', color: '#ff4040', accent: '#ffdada', rate: 0.9, count: 1 },
  { name: 'Helios Lance', style: 'beam', blurb: 'Holds the sun by the handle.', color: '#ffb01f', accent: '#fff3c4', rate: 8, count: 1 },
  { name: 'Tempest Vulcan', style: 'auto', blurb: 'A storm with a trigger.', color: '#2bc4e6', accent: '#d5faff', rate: 10, count: 1 },
  { name: 'Nova Scattergun', style: 'spread', blurb: 'Blooms once per second.', color: '#ff7a3d', accent: '#ffe6c9', rate: 1.35, count: 7 },
  { name: 'Void Disruptor', style: 'void', blurb: 'Drags villains into a very bad place.', color: '#b04dff', accent: '#f0d4ff', rate: 0.7, count: 1 },
  { name: 'Starlight Rail', style: 'rail', blurb: 'Draws a new constellation.', color: '#5f8cff', accent: '#ffffff', rate: 1.05, count: 1 },
  { name: 'Photon Breaker', style: 'beam', blurb: 'Solid light. Solid results.', color: '#ff5fd2', accent: '#ffe0f8', rate: 9, count: 1 },
  { name: 'Quantum Cannon', style: 'rocket', blurb: 'The hit is here and everywhere.', color: '#22b8ff', accent: '#d9f6ff', rate: 0.9, count: 1 },
  { name: 'Hyperion Swarm', style: 'rocket', blurb: 'Nine rockets. Zero mercy.', color: '#5bd13a', accent: '#f0ffd0', rate: 0.8, count: 4 },
  { name: 'Titan Accelerator', style: 'rail', blurb: 'A particle collider with a grip.', color: '#ff9a1f', accent: '#fff0cc', rate: 0.8, count: 1 },
  { name: 'Omega Singularity', style: 'void', blurb: 'The last gun. Ask anyone. You cannot.', color: '#ffcf3d', accent: '#fff7d6', rate: 0.85, count: 1 },
];

/** Tiers past 25 reuse the 25 bodies in a new finish. */
export const PRESTIGE_PREFIXES = [
  'Prime',
  'Overclocked',
  'Aether',
  'Eclipse',
  'Valkyrie',
  'Sentinel',
  'Obsidian',
  'Celestial',
  'Sovereign',
  'Infinity',
];

export const STYLE_LABEL: Record<FireStyle, string> = {
  single: 'Single',
  burst: 'Burst',
  auto: 'Auto',
  spread: 'Scatter',
  rail: 'Pierce',
  arc: 'Chain',
  beam: 'Beam',
  rocket: 'Blast',
  void: 'Void',
};

export const STYLE_HINT: Record<FireStyle, string> = {
  single: 'Heavy single shots',
  burst: 'Tight bursts',
  auto: 'Non-stop fire',
  spread: 'Pellets that shove villains back',
  rail: 'Goes through everyone in line',
  arc: 'Jumps to nearby villains',
  beam: 'Constant melting beam',
  rocket: 'Splash damage',
  void: 'Pulls villains together, then pops',
};
