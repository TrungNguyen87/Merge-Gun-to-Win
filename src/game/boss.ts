/** What sector bosses can do, and what they have to say about it. */
import type { HazardFx, LobFx } from './combat';
import type { BiomeDef } from './types';

type AttackKind = 'half' | 'lanes' | 'sweep' | 'lobs' | 'summon' | 'guard' | 'decoys' | 'dash';

export interface AttackDef {
  id: string;
  callout: string;
  /** what others shout when they borrow it */
  lent?: string;
  kind: AttackKind;
  fx?: HazardFx;
  lob?: LobFx;
  count?: number;
  freeze?: boolean;
}

type Headgear = BiomeDef['headgear'];

const ATTACKS: Record<Headgear, AttackDef[]> = {
  fedora: [
    { id: 'tommy', callout: 'Bullet sweep!', kind: 'sweep', fx: 'bullets' },
    { id: 'goons', callout: 'Get them, boys!', lent: 'Help me out here!', kind: 'summon', count: 3 },
  ],
  visorHelmet: [
    { id: 'fist', callout: 'Iron fist!', kind: 'half', fx: 'fist' },
    { id: 'vault', callout: 'Vault closed!', lent: 'Can’t touch this!', kind: 'guard' },
  ],
  gasMask: [
    { id: 'globs', callout: 'Slime time!', kind: 'lobs', lob: 'slime', count: 4 },
    { id: 'puddle', callout: 'Sludge wave!', kind: 'half', fx: 'slime' },
  ],
  ninjaHood: [
    { id: 'dash', callout: 'Shadow slash!', kind: 'dash', fx: 'blade' },
    { id: 'stars', callout: 'Shuriken storm!', kind: 'lobs', lob: 'shuriken', count: 5 },
  ],
  magmaHorns: [
    { id: 'meteors', callout: 'Meteor shower!', kind: 'lobs', lob: 'meteor', count: 5 },
    { id: 'pound', callout: 'Ground pound!', kind: 'half', fx: 'lava' },
  ],
  iceCrown: [
    { id: 'coldray', callout: 'Freeze ray!', kind: 'half', fx: 'ice', freeze: true },
    { id: 'icicles', callout: 'Icicle rain!', kind: 'lobs', lob: 'icicle', count: 5 },
  ],
  pirateTricorn: [
    { id: 'cannon', callout: 'Fire the cannon!', kind: 'lobs', lob: 'cannonball', count: 5 },
    { id: 'broadside', callout: 'Broadside!', kind: 'sweep', fx: 'broadside' },
  ],
  desertCrown: [
    { id: 'mirage', callout: 'Find the real king!', lent: 'Which one is me?', kind: 'decoys' },
    { id: 'spikes', callout: 'Rise, sands!', lent: 'Mind the spikes!', kind: 'lanes', fx: 'sand' },
  ],
  voidHood: [
    { id: 'beam', callout: 'Star beam!', kind: 'sweep', fx: 'beam' },
    { id: 'orbs', callout: 'Orbs away!', kind: 'lobs', lob: 'orb', count: 6 },
  ],
  omegaHalo: [
    { id: 'gauntlet', callout: 'Doom gauntlet!', kind: 'half', fx: 'doom' },
    { id: 'skulls', callout: 'Skull barrage!', kind: 'lobs', lob: 'skull', count: 6 },
    { id: 'judgement', callout: 'Final judgement!', kind: 'sweep', fx: 'beam' },
    { id: 'army', callout: 'Kneel!', kind: 'summon', count: 4 },
  ],
};

const PLACES = Object.keys(ATTACKS) as Headgear[];
/** From this world on every boss has learned something from a colleague. */
const LESSONS_FROM = 3;

/** The attacks of a sector's boss, in the order they come. */
export function attacksOf(biome: BiomeDef): AttackDef[] {
  const own = ATTACKS[biome.headgear];
  const lesson = biome.world - LESSONS_FROM + 1;
  if (lesson < 1) return own;
  // The teacher is one place further along in every world, so it is never the same one twice.
  const taught = ATTACKS[PLACES[(PLACES.indexOf(biome.headgear) + lesson) % PLACES.length]];
  const { lent, ...attack } = taught[biome.world % taught.length];
  return [own[0], { ...attack, callout: lent ?? attack.callout }, ...own.slice(1)];
}

const QUOTES: Record<Headgear, string[]> = {
  fedora: [
    'Nice street. Would be a shame if something happened to it.',
    'You owe me. With interest.',
    'I made you an offer. You brought a bazooka.',
    'My lawyer says I was never here.',
    'Take your hat off when you lose to me.',
  ],
  visorHelmet: [
    'You want in? Knock. I dare you.',
    'Your account has been closed.',
    'I bench-press safes. Full ones.',
    'All withdrawals are final.',
    'The key? I ate it.',
  ],
  gasMask: [
    'Do forgive the smell. It is me.',
    'Breathe in. No? Smart.',
    'I fell into a vat once. Best day ever.',
    'Do not touch anything green.',
    'Everything ends up in the drain. Even you.',
  ],
  ninjaHood: [
    'You already lost. You just have not noticed.',
    'Blink. Go on.',
    'I left my card in your pocket. Yesterday.',
    'Loud guns. Quiet ending.',
    'You heard me? Then I wanted you to.',
  ],
  magmaHorns: [
    'I like my heroes well done.',
    'You wanted a warm welcome?',
    'Sunscreen will not help.',
    'I sneeze lava. Bless me.',
    'Who wants to be a candle?',
  ],
  iceCrown: [
    'Chill out. Permanently.',
    'I kept a shelf free for you.',
    'Absolute zero. That is also your score.',
    'Careful. Science is slippery.',
    'Smile! You will be holding it for a while.',
  ],
  pirateTricorn: [
    'Hand over the guns and nobody walks the plank!',
    'X marks the spot. You are standing on it.',
    'Finders keepers. I found your road.',
    'My parrot wanted your job. I said no.',
    'Weather today: cannonballs.',
  ],
  desertCrown: [
    'Which of me would you like to lose to?',
    'I waited four thousand years. Do not bore me.',
    'That is not a mirage. That is a queue.',
    'Wipe your feet. This is a palace.',
    'Sand gets everywhere. So do I.',
  ],
  voidHood: [
    'Your planet has been reviewed. One star.',
    'We come in peace. Kidding.',
    'I parked on your moon. It broke.',
    'Take me to your leader. Oh. It is you.',
    'In space, nobody hears you reload.',
  ],
  // They guard the end of a world, so each of them gets a line of their own.
  omegaHalo: [
    'A hundred levels. For this. Kneel.',
    'You beat my twin. I am the good-looking one.',
    'Every villain you met works for me. Most of them badly.',
    'I ordered the rain. You are welcome.',
    'Five hundred levels to water my plants. Thank you.',
    'This planet was blue before I got annoyed.',
    'I turned off the lights. Go home.',
    'Cold feet? Everybody gets them up here.',
    'I burned the maps. How did you find me?',
    'A thousand levels. For this. Kneel.',
  ],
};

export function quoteOf(biome: BiomeDef): string {
  const lines = QUOTES[biome.headgear];
  return lines[(biome.world - 1) % lines.length];
}
