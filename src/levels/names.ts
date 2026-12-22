/** Words for level names. A name is one word for the place and one for the way the map was grown: "Gilded Canals". */
import type { BiomeDef } from '../game/types';

export const PLACE_WORDS: Record<BiomeDef['headgear'], string[]> = {
  fedora: ['Crooked', 'Rusty', 'Back Door', 'Midnight', 'Soggy', 'Greasy', 'Boarded-Up', 'Lamplit', 'Two-Bit', 'Smoky', 'Leaky', 'Chalk', 'Red Brick', 'Stray Cat', 'Payphone', 'Fire Escape', 'Shady', 'Downtown'],
  visorHelmet: ['Marble', 'Gilded', 'Locked', 'Velvet', 'Brass', 'Overdrawn', 'Copper', 'Silver', 'Counterfeit', 'Numbered', 'Polished', 'Bonded', 'Penny', 'Jackpot', 'Armored', 'Time-Lock', 'Platinum', 'Bankrupt'],
  gasMask: ['Dripping', 'Slimy', 'Gurgling', 'Murky', 'Corroded', 'Mossy', 'Sunken', 'Bubbling', 'Rancid', 'Echoing', 'Clogged', 'Toxic', 'Slippery', 'Rat King', 'Festering', 'Pea Green', 'Flushed', 'Moldy'],
  ninjaHood: ['Neon', 'Flickering', 'Windy', 'Antenna', 'Billboard', 'Moonlit', 'Satellite', 'Buzzing', 'Skyline', 'Electric', 'Paper Lantern', 'Noodle', 'Static', 'Humming', 'Violet', 'Penthouse', 'Rain-Slick', 'Silent'],
  magmaHorns: ['Molten', 'Scorched', 'Sooty', 'Cinder', 'Iron', 'Anvil', 'Smoking', 'Hammered', 'Furnace', 'Ashen', 'Glowing', 'Slag', 'Blistered', 'Bellows', 'Ember', 'Charcoal', 'White-Hot', 'Riveted'],
  iceCrown: ['Frozen', 'Brittle', 'Frosted', 'Glassy', 'Shivering', 'Snowbound', 'Icicle', 'Pale', 'Cracked', 'Powder', 'Deep Blue', 'Arctic', 'Numb', 'Crystal', 'Whiteout', 'Sub-Zero', 'Slushy', 'Hailstone'],
  pirateTricorn: ['Drifting', 'Windswept', 'Cloudy', 'Rigged', 'Tattered', 'Gale-Force', 'Floating', 'Cannonball', 'High', 'Feather', 'Thunder', 'Anchor', 'Propeller', 'Breezy', 'Sailcloth', 'Stormy', 'Jolly', 'Mutiny'],
  desertCrown: ['Sunbaked', 'Shifting', 'Golden', 'Buried', 'Scorpion', 'Dusty', 'Bleached', 'Cactus', 'Mirage', 'Sandstone', 'Parched', 'Camel', 'Thirsty', 'Carved', 'Jackal', 'High Noon', 'Pharaoh', 'Tumbleweed'],
  voidHood: ['Zero-G', 'Orbiting', 'Airlock', 'Lunar', 'Comet', 'Weightless', 'Pressurized', 'Solar', 'Magnetic', 'Blinking', 'Titanium', 'Starlit', 'Vacuum', 'Docking', 'Cosmic', 'Tractor Beam', 'Outer', 'Meteor'],
  omegaHalo: ['Final', 'Shattered', 'Burning', 'Cursed', 'Broken', 'Blackened', 'Howling', 'Merciless', 'Crimson', 'Fallen', 'Grim', 'Obsidian', 'Endless', 'Ruined', 'Hollow', 'Doomed', 'Fateful', 'Screaming'],
};

/** By recipe id, see recipes.ts. */
export const MAP_WORDS: Record<string, string[]> = {
  lakes: ['Shallows', 'Ponds', 'Marsh', 'Basin', 'Wetlands', 'Puddles'],
  river: ['Crossing', 'Ford', 'Bend', 'Banks', 'Current', 'Stepping Stones'],
  ridges: ['Ridge', 'Slopes', 'Drifts', 'Terraces', 'Crests', 'Foothills'],
  town: ['Blocks', 'Quarter', 'Corner', 'Crossroads', 'Precinct', 'Square'],
  yards: ['Yard', 'Lots', 'Courts', 'Corrals', 'Fences', 'Junkyard'],
  canals: ['Canals', 'Locks', 'Docks', 'Piers', 'Channels', 'Waterfront'],
  rooms: ['Compound', 'Offices', 'Chambers', 'Quarters', 'Storerooms', 'Barracks'],
  blocks: ['Warehouse', 'Depot', 'Stacks', 'Loading Bay', 'Storage', 'Market'],
  gates: ['Checkpoint', 'Gates', 'Slalom', 'Barriers', 'Toll Road', 'Turnstiles'],
  cave: ['Cavern', 'Grotto', 'Burrow', 'Den', 'Warren', 'Hollows'],
  isles: ['Isles', 'Atoll', 'Lagoon', 'Reef', 'Cove', 'Archipelago'],
  rubble: ['Rubble', 'Ruins', 'Boulders', 'Crags', 'Quarry', 'Debris'],
  tunnels: ['Detour', 'Passage', 'Shortcut', 'Tunnel', 'Bypass', 'Underpass'],
  trenches: ['Trench', 'Ditch', 'Gully', 'Furrow', 'Gutter', 'Dugout'],
  pits: ['Clearing', 'Pit', 'Ring', 'Bowl', 'Sinkhole', 'Playground'],
  delta: ['Delta', 'Creek', 'Streams', 'Headwaters', 'Overflow', 'Tributary'],
  hedges: ['Thicket', 'Brambles', 'Roots', 'Vines', 'Tangle', 'Overgrowth'],
  streets: ['Fork', 'Back Roads', 'Turnpike', 'Junction', 'Side Streets', 'Dead End'],
};

export const BOSS_WORDS = ['Throne', 'Arena', 'Showdown', 'Stronghold', 'Hideout', 'Last Stand', 'Court', 'Reckoning'];
