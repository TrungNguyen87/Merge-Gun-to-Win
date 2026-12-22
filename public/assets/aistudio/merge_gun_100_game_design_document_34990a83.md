# Merge Gun 100: Villain Hunt — Game Design Document (GDD)

## 1. High Concept & Core Loop
**Merge Gun 100: Villain Hunt** is a **merge + squad shooter** that plays like a living comic book. Players buy guns, merge matching pairs on a 5 × 4 rack, and hand the five best guns to a squad of heroes. The squad marches down a road, fires on its own, and holds a rolling barricade against waves of villains. The player steers, dodges, picks targets, and chooses who fights. The campaign has **1,000 levels in ten worlds**, and every level is fought on its own map, drawn by a level engine (section 3).

### The Core Loop
1. **Fight.** The squad shoots by itself. The player slides it left and right, taps villains to focus fire, and fires off special moves.
2. **Earn** gold, gems and stars from villains, cleared levels, supply crates and time away.
3. **Buy and merge.** Two guns of the same tier become one of the next tier.
4. **Upgrade** damage, supply, barricade, crits and shop stock.
5. **Build the squad.** Sector bosses unlock new heroes with their own perks.
6. **Beat the boss** on every 10th level. After level 50, a **rebirth** trades the run for permanent damage, gold and gems.

Pacing target, checked with simulated players: an attentive run finishes the first world (100 levels) in about 20 minutes and all 1,000 levels in about 6 hours. A run that is left alone needs about 25 minutes and 12 hours. A lost fight should cost seconds, not an evening of grinding.

---

## 2. Gameplay & Mechanics

### 2.1 Controls
| Action | Touch | Mouse & keyboard |
| :--- | :--- | :--- |
| Move the squad | Drag the road | Drag the road, `A` / `D` or arrow keys |
| Focus fire on a villain | Tap it | Click it |
| Break a boss attack | Tap the star | Click the star |
| Pop a falling shell, free a frozen hero | Tap it | Click it |
| Set off a barrel | Tap it | Click it |
| Special moves | Tap the button | `1` `2` `3` |
| Buy, merge all | Buttons | `Space` or `B`, `M` |
| Upgrades, heroes | Buttons | `U`, `H` |
| Auto-advance, pause | Buttons | `T`, `Esc` |

If nobody steers, the squad drifts towards the action and tries to dodge, only slower than a player would.

### 2.2 Movement and Position
* Villains in line with the squad take **25% more damage**, so sliding is also aiming.
* Red strips on the road mark incoming attacks. A clean dodge adds to the combo and shortens special-move cooldowns.
* Supply crates drop in front of the barricade. Park the squad in front of one to hook it in.
* The barricade is the squad's health bar. When it breaks, the squad regroups and tries again.
* A level is longer than one screen. After every wave the squad moves up to the next stretch of the map.

### 2.3 The Ground
| Tile | Villains | Bullets |
| :--- | :--- | :--- |
| Tall wall | Walk around it | Stopped, so villains can hide behind it |
| Low cover | Walk around it | Fly over it |
| Pool | Walk around it | Fly over it |
| Mud | Slowed down to about half | Fly over it |
| Crates | Walk around them | Stopped until the crates are shot to pieces |
| Barrel | Walk around it | Set it off: everybody nearby gets hurt |

Villains find their way with signposts on every cell (Dijkstra's algorithm, worked out from the barricade), and not all of them prefer the same alley. The squad only aims at what it can see. Flying shells and jetpackers ignore the ground.

### 2.4 The Squad
Up to five heroes fight at once. The first in line carries the best gun, the second the next best, and so on. New runs start with two; the rest step up as the rack fills. Heroes can trade places or swap with the bench at any time on the **Heroes** page.

| Hero | Joins | Look | Perk |
| :--- | :--- | :--- | :--- |
| **Ace** | Start | Red bandana, blond spikes | +10% crit chance for Ace |
| **Sarge** | Start | Grey moustache, scar, red beret, field radio | The whole squad fires 8% faster |
| **Nova** | 3 guns | Purple puffs, goggles, power pack | Bomber blasts hit 50% harder |
| **Byte** | 4 guns | Robot with a screen for a face | Shoots down one falling shell every 6 s |
| **Raven** | 5 guns | Black ponytail, crossed blades | Critical hits do 15% more damage |
| **Brick** | Level 10 boss | Orange mohawk, spiked shoulders | Barricade takes 15% less damage |
| **Wyatt** | Level 20 boss | Wide hat, bandana, long coat | Villains drop 12% more gold |
| **Vix** | Level 30 boss | Fox hood and tail | +10% damage to bruisers and bosses |
| **Doc** | Level 40 boss | White coat, silver bun, spectacles | Stunned heroes recover twice as fast |
| **Kane** | Level 50 boss | Steel jaw, red eye, exhaust stacks | Shields take 50% more damage |

### 2.5 Guns
Every one of the 25 named tiers has its own model and one of nine firing styles. Past tier 25 the models return in new colours.

| Style | What it does | Example |
| :--- | :--- | :--- |
| Single, burst, auto | Plain fire at three rhythms | Scout Pistol, Tactical Burst, Shredder Minigun |
| Spread | Pellets fan out, strongest up close | Riot Shotgun |
| Rail | Goes through everything in line | Longbow Rifle |
| Arc | Jumps to neighbours | Arc Shotgun |
| Beam | Grows stronger on one target | Helios Lance |
| Rocket | Splash damage | Quantum Cannon |
| Void | Pulls villains together | Void Disruptor |

### 2.6 Villains
Every sector dresses the same ten classes in its own outfit, so silhouettes teach the rules and costumes give the place its character.

| Class | From level | Behaviour |
| :--- | :--- | :--- |
| Goon | 1 | Marches in, hits the barricade |
| Bruiser | 2 | Slow, tough, breaks barricades |
| Runner | 3 | Fast, zig-zags |
| Shield Bearer | 6 | Soaks up bullets; pierce, blast and chain go past the shield |
| **Captain** | 12 | Orders the others to charge. When the captain falls, they freeze |
| Bomber | 16 | Explodes: good in a crowd, bad at the barricade |
| Mortar Man | 17 | Lobs shells that can be tapped out of the air |
| **Sniper** | 23 | Follows one hero with a red line, holds it still, fires |
| Jetpacker | 28 | Flies over the barricade and bonks heroes |
| Medic | 34 | Heals everyone nearby |

### 2.7 Bosses
A boss holds the road for 35 seconds. Each has its own attacks, announced in a speech bubble. While it winds up, a star opens on its chest: enough hits break the attack and stagger the boss. Under 35% health it gets angry and faster.

| Place | Boss in world 1 | Attacks |
| :--- | :--- | :--- |
| Street | The Shadow Capo | Bullet sweep, calls in goons |
| Bank | Iron Knuckle | Iron fist, closes the vault (guard) |
| Sewers | Baron Sludge | Slime globs, sludge wave |
| Rooftops | Phantom Blade | Shadow slash, shuriken storm |
| Foundry | Inferno Warlord | Meteor shower, ground pound |
| Ice lab | Dr. Absolute | Freeze ray, icicle rain |
| Sky fort | Captain Dreadnought | Cannon fire, broadside |
| Desert | The Mirage King | Decoys (the fakes cast no shadow), sand spikes |
| Station | Star Overlord | Star beam, orbs |
| Doomsday | Supreme Overlord | Gauntlet, skull barrage, final judgement, calls an army |

There are 100 bosses, one for each sector. From world 3 on every boss has also learned one attack from a colleague, a different one in every world, and has something new to say.

### 2.8 Special Moves
| Move | Unlocks | Effect | Cooldown |
| :--- | :--- | :--- | :--- |
| Airstrike | Level 4 | Bombs the whole road | 30 s |
| Overdrive | Level 8 | Double fire rate for 6 s | 38 s |
| Freeze Frame | Level 15 | Stops villains for 4.5 s | 48 s |

### 2.9 Economy and Stars
* **Shop.** Sells guns four tiers below the best gun of the run. Each purchase raises the price by 12%; every time the stock improves, half of that climb is forgiven. This keeps buying worthwhile all the way through.
* **Upgrades.** Gold: weapon mastery (+15% damage per level), supply line (gold per second), barricade (blocks a growing share of hits). Gems: critical hits (+4% chance up to 60%, +0.25× damage), better stock (higher starting tier).
* **Stars.** Three for every level: beat it, keep 80% of the barricade, finish in under 18 seconds (25 for a boss). They can be collected over several visits. A sector with all 30 stars pays 30 gems.
* **Gems.** From cleared levels (more on every 5th and 10th level), full sectors, every 5th gun tier, crates and rebirths.
* **Rebirth.** From level 50, then every 50 levels further. Each adds +1× damage and +25% gold, plus gems. Heroes, special moves and stars stay.
* **Keeping pace.** Gold grows a little slower than the villains' health for the first 60 levels and equally fast from then on, so level 900 plays about as briskly as level 90.
* **Time away.** Up to 8 hours of supply-line gold.

---

## 3. The Level Engine

Every level is made from a number. The same number always gives the same map, on every device, so nothing has to be stored or downloaded. Changing one constant (`CAMPAIGN_SEED` in `src/levels/campaign.ts`) makes 1,000 new levels.

### 3.1 Six Algorithms, Eighteen Recipes
The road is a chequerboard, 12 cells wide and 60 long (36 in a boss arena). Six well-known algorithms draw on it, in three recipes each.

| Algorithm | Kind of map | Recipes |
| :--- | :--- | :--- |
| Perlin and simplex noise (`noise.ts`) | Landscape | Lakes, winding rivers with fords, slanting ridges |
| Wave function collapse (`wfc.ts`) | Town | Houses and squares, fenced yards, canals. Small street tiles that only fit where their edges match |
| Binary space partitioning (`bsp.ts`) | Compound | Rooms with doors, warehouse blocks, rows of gates |
| Cellular automata (`cellular.ts`) | Cave | Caves, islands, rubble |
| Random walk (`walk.ts`) | Tunnel | Tunnels, trenches, pits |
| L-systems (`lsystem.ts`) | Branches | River deltas, hedges, side streets. The same code grows the trees on the maps |

### 3.2 From Draft to Playable Map
A recipe only makes a rough draft. `generate.ts` turns it into a level:
1. Sweep away crumbs and clear the ground in front of each barricade.
2. Thin out crowded maps, open blocked roads with gaps and fords, fill in ground that nobody can reach.
3. Lower the walls that hide villains for too long.
4. Measure the result: how much is blocked, how long the way is, how often the villains are in view. The best of up to six attempts wins.
5. Add crates, barrels and mud where they matter.

One map takes about 8 milliseconds. The next one is drawn in small slices during the fight, so there is no loading time.

### 3.3 The Campaign
* 10 worlds × 10 sectors × 10 levels. Neighbouring levels never use the same algorithm, and every sector uses all six.
* Every level has its own name, crowd of villains and formation.
* From level 21 on, about four levels in ten have a **twist**: Swarm, Giants, Fast Forward, Powder Keg, Mudslide, Payday, Thick Fog, Ambush or Plated.
* Behind level 1,000 the engine simply carries on: endless mode.
* **The level atlas** shows a small map of every level with its stars. Levels ahead are pencil sketches. The card below tells which algorithm made the map, what is odd about it, who is coming, and its seed.

### 3.4 Safety Net
`npm run check:levels` builds all 1,000 levels and proves that each one can be crossed, that no ground is walled in, that villains are in view often enough, that the same seed gives the same map twice, and that no name or map repeats. It runs before every deployment, so a broken level cannot reach the live game.

---

## 4. Art Concept & Visual Direction

### 4.1 Aesthetic: "A playable comic book"
* **Characters** are chunky 3D figures, like vinyl toys, with thick ink outlines and halftone dots in the shadows. Every character must be recognisable from its silhouette alone, and heroes also from behind, because that is how the player sees them.
* **Faces come in two tempers.** Goons, runners, bombers and jetpackers pull cartoon faces. Sarge, Raven, Doc, Wyatt, Kane, and the villains who mean business (captains, snipers, bruisers, shield bearers, mortar men) are **dead serious**: narrowed eyes under heavy lids, pressed brows, a level mouth. The contrast is what makes both work.
* **Colour.** Bright, saturated sector palettes instead of one dark backdrop. Warm yellow and paper white belong to the interface, red to danger, green to matches and barricade.
* **Interface.** Printed-page look: ink borders, offset shadows, paper texture dots, stamped headings.
* **Lettering.** Bangers for sound words and headings, Barlow Condensed for labels and numbers, Barlow for text.

### 4.2 Places
Ten kinds of place, each with its own scenery, villain outfit, walls, boulders, fences, low platforms, plants and liquids. Every sector is one of them with its own name, boss and colours.

| Place | World 1 | Villain outfit | Its maps are made of |
| :--- | :--- | :--- | :--- |
| Street | Street Alley | Fedora, suit, tie | Brick walls, dumpsters, flower beds, water |
| Bank | Bank Vault | Crash helmet, jail stripes | Vaults, stacks of cash, podiums, gold bars |
| Sewers | Toxic Sewers | Gas mask, hazard coat | Mossy stones, pipes, gratings, slime |
| Rooftops | Neon Rooftops | Ninja hood, headband | Air conditioners, neon signs, solar panels |
| Foundry | Lava Foundry | Stone skin, horns, flames | Furnaces, steel plates, lava |
| Ice lab | Frozen Lab | Ice crown, frosted beard, fur coat | Ice blocks, snow drifts, freezing water |
| Sky fort | Sky Fortress | Tricorn, eyepatch, captain's coat | Cannons, treasure chests, holes with clouds far below |
| Desert | Desert Citadel | Pharaoh headcloth, bandages | Stepped tombs, fallen columns, oases |
| Station | Orbital Station | One-eyed alien trooper | Computers, landing pads, open space |
| Doomsday | Doomsday Core | Skull, golden horns, halo | Black stone, altars, bone fences, lava |

### 4.3 Worlds
| World | Levels | What it is like |
| :--- | :--- | :--- |
| Villain City | 1–100 | Ten sectors, ten bosses, one very long street |
| The Rift | 101–200 | The same places in strange colours |
| Golden Hour | 201–300 | Low sun, long warm light |
| Monsoon | 301–400 | Rain, mist and steel blue |
| Overgrowth | 401–500 | Everything has turned green |
| Red Planet | 501–600 | Rust and dust |
| Blackout | 601–700 | Night, with glowing edges |
| Deep Winter | 701–800 | Pale, cold, snowed in |
| Ash Country | 801–900 | Grey ash over glowing embers |
| Zero Hour | 901–1,000 | The last hundred levels |

A world is made by grading all colours of a place, like a film, and by its weather. The order of the places changes from world to world.

### 4.4 Movement & "Juice"
* Villains walk, sprint, stomp, fly and kneel in their own way. They squash and pull a face when hit, and fall apart into their pieces when beaten.
* Heroes lean into the slide, recoil, cheer after a win, get stunned and frozen.
* Maps unfold out of the road like the pages of a pop-up book, and fold flat again when the level is won.
* Hits are lettered ("KRAK!", "BLAM!", "CHARGE!"). Damage numbers on one villain add up instead of piling up.
* The camera kicks, focuses on falling bosses and slows down for the final blow. Players who ask their system for reduced motion get a calmer version.
* All sound effects and the music are synthesised with Web Audio; there are no audio files.
