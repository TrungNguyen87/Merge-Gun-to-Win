# Merge Gun 100: Villain Hunt — Game Design Document (GDD)

## 1. High Concept & Core Loop
**Merge Gun 100: Villain Hunt** is a **merge + squad shooter** that plays like a living comic book. Players buy guns, merge matching pairs on a 5 × 4 rack, and hand the five best guns to a squad of heroes. The squad marches down a road, fires on its own, and holds a rolling barricade against waves of villains. The player steers, dodges, picks targets, and chooses who fights.

### The Core Loop
1. **Fight.** The squad shoots by itself. The player slides it left and right, taps villains to focus fire, and fires off special moves.
2. **Earn** gold and gems from villains, stage clears, supply crates and time away.
3. **Buy and merge.** Two guns of the same tier become one of the next tier.
4. **Upgrade** damage, supply, barricade, crits and shop stock.
5. **Build the squad.** Sector bosses unlock new heroes with their own perks.
6. **Beat the boss** on every 10th stage. After stage 50, a **rebirth** trades the run for permanent damage, gold and gems.

Pacing target, checked with simulated players: an attentive run reaches stage 100 in 18 to 25 minutes, a run that is left alone in about 30. A lost fight should cost seconds, not an evening of grinding.

---

## 2. Gameplay & Mechanics

### 2.1 Controls
| Action | Touch | Mouse & keyboard |
| :--- | :--- | :--- |
| Move the squad | Drag the road | Drag the road, `A` / `D` or arrow keys |
| Focus fire on a villain | Tap it | Click it |
| Break a boss attack | Tap the star | Click the star |
| Pop a falling shell, free a frozen hero | Tap it | Click it |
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

### 2.3 The Squad
Up to five heroes fight at once. The first in line carries the best gun, the second the next best, and so on. New runs start with two; the rest step up as the rack fills. Heroes can trade places or swap with the bench at any time on the **Heroes** page.

| Hero | Joins | Look | Perk |
| :--- | :--- | :--- | :--- |
| **Ace** | Start | Red bandana, blond spikes | +10% crit chance for Ace |
| **Sarge** | Start | Grey moustache, scar, red beret, field radio | The whole squad fires 8% faster |
| **Nova** | 3 guns | Purple puffs, goggles, power pack | Bomber blasts hit 50% harder |
| **Byte** | 4 guns | Robot with a screen for a face | Shoots down one falling shell every 6 s |
| **Raven** | 5 guns | Black ponytail, crossed blades | Critical hits do 15% more damage |
| **Brick** | Stage 10 boss | Orange mohawk, spiked shoulders | Barricade takes 15% less damage |
| **Wyatt** | Stage 20 boss | Wide hat, bandana, long coat | Villains drop 12% more gold |
| **Vix** | Stage 30 boss | Fox hood and tail | +10% damage to bruisers and bosses |
| **Doc** | Stage 40 boss | White coat, silver bun, spectacles | Stunned heroes recover twice as fast |
| **Kane** | Stage 50 boss | Steel jaw, red eye, exhaust stacks | Shields take 50% more damage |

### 2.4 Guns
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

### 2.5 Villains
Every sector dresses the same ten classes in its own outfit, so silhouettes teach the rules and costumes give the place its character.

| Class | From stage | Behaviour |
| :--- | :--- | :--- |
| Goon | 1 | Marches in, hits the barricade |
| Bruiser | 1 | Slow, tough, breaks barricades |
| Runner | 3 | Fast, zig-zags |
| Shield Bearer | 6 | Soaks up bullets; pierce, blast and chain go past the shield |
| **Captain** | 12 | Orders the others to charge. When the captain falls, they freeze |
| Bomber | 16 | Explodes: good in a crowd, bad at the barricade |
| Mortar Man | 17 | Lobs shells that can be tapped out of the air |
| **Sniper** | 23 | Follows one hero with a red line, holds it still, fires |
| Jetpacker | 28 | Flies over the barricade and bonks heroes |
| Medic | 34 | Heals everyone nearby |

### 2.6 Bosses
A boss holds the road for 35 seconds. Each has its own attacks, announced in a speech bubble. While it winds up, a star opens on its chest: enough hits break the attack and stagger the boss. Under 35% health it gets angry and faster.

| Stage | Boss | World 2 | Attacks |
| :--- | :--- | :--- | :--- |
| 10 | The Shadow Capo | Dockside Reaper | Bullet sweep, calls in goons |
| 20 | Iron Knuckle | The Bullion Titan | Iron fist, closes the vault (guard) |
| 30 | Baron Sludge | Dr. Biohazard | Slime globs, sludge wave |
| 40 | Phantom Blade | Zero Protocol | Shadow slash, shuriken storm |
| 50 | Inferno Warlord | Magma Sovereign | Meteor shower, ground pound |
| 60 | Dr. Absolute | Frost Emperor | Freeze ray, icicle rain |
| 70 | Captain Dreadnought | Admiral Tempest | Cannon fire, broadside |
| 80 | The Mirage King | Solar Pharaoh | Decoys (the fakes cast no shadow), sand spikes |
| 90 | Star Overlord | Galaxy Eater | Star beam, orbs |
| 100 | Supreme Overlord | Omega Architect | Gauntlet, skull barrage, final judgement, calls an army |

### 2.7 Special Moves
| Move | Unlocks | Effect | Cooldown |
| :--- | :--- | :--- | :--- |
| Airstrike | Stage 4 | Bombs the whole road | 30 s |
| Overdrive | Stage 8 | Double fire rate for 6 s | 38 s |
| Freeze Frame | Stage 15 | Stops villains for 4.5 s | 48 s |

### 2.8 Economy
* **Shop.** Sells guns four tiers below the best gun of the run. Each purchase raises the price by 12%; every time the stock improves, half of that climb is forgiven. This keeps buying worthwhile all the way through.
* **Upgrades.** Gold: weapon mastery (+15% damage per level), supply line (gold per second), barricade (blocks a growing share of hits). Gems: critical hits (+4% chance up to 60%, +0.25× damage), better stock (higher starting tier).
* **Gems.** From stage clears (more on every 5th and 10th stage), every 5th gun tier, crates and rebirths.
* **Rebirth.** From stage 50, then every 50 stages further. Each adds +1× damage and +25% gold, plus gems. Heroes and special moves stay.
* **Time away.** Up to 8 hours of supply-line gold.

---

## 3. Art Concept & Visual Direction

### 3.1 Aesthetic: "A playable comic book"
* **Characters** are chunky 3D figures, like vinyl toys, with thick ink outlines and halftone dots in the shadows. Every character must be recognisable from its silhouette alone, and heroes also from behind, because that is how the player sees them.
* **Faces come in two tempers.** Goons, runners, bombers and jetpackers pull cartoon faces. Sarge, Raven, Doc, Wyatt, Kane, and the villains who mean business (captains, snipers, bruisers, shield bearers, mortar men) are **dead serious**: narrowed eyes under heavy lids, pressed brows, a level mouth. The contrast is what makes both work.
* **Colour.** Bright, saturated sector palettes instead of one dark backdrop. Warm yellow and paper white belong to the interface, red to danger, green to matches and barricade.
* **Interface.** Printed-page look: ink borders, offset shadows, paper texture dots, stamped headings.
* **Lettering.** Bangers for sound words and headings, Barlow Condensed for labels and numbers, Barlow for text.

### 3.2 Sectors
| Sector | World 1 | World 2 | Villain outfit |
| :--- | :--- | :--- | :--- |
| 1 | Street Alley | Midnight Harbor | Fedora, suit, tie |
| 2 | Bank Vault | Gold Reserve | Crash helmet, jail stripes |
| 3 | Toxic Sewers | Venom Plant | Gas mask, hazard coat |
| 4 | Neon Rooftops | Synth Spire | Ninja hood, headband |
| 5 | Lava Foundry | Obsidian Core | Stone skin, horns, flames |
| 6 | Frozen Lab | Glacier Bunker | Ice crown, frosted beard, fur coat |
| 7 | Sky Fortress | Cloud Armada | Tricorn, eyepatch, captain's coat |
| 8 | Desert Citadel | Crimson Dunes | Pharaoh headcloth, bandages |
| 9 | Orbital Station | Nebula Rift | One-eyed alien trooper |
| 10 | Doomsday Core | Apex Singularity | Skull, golden horns, halo |

### 3.3 Movement & "Juice"
* Villains walk, sprint, stomp, fly and kneel in their own way. They squash and pull a face when hit, and fall apart into their pieces when beaten.
* Heroes lean into the slide, recoil, cheer after a win, get stunned and frozen.
* Hits are lettered ("KRAK!", "BLAM!", "CHARGE!"). Damage numbers on one villain add up instead of piling up.
* The camera kicks, focuses on falling bosses and slows down for the final blow. Players who ask their system for reduced motion get a calmer version.
* All sound effects and the music are synthesised with Web Audio; there are no audio files.
