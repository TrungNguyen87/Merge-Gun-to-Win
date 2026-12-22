# Merge Gun 100: Villain Hunt — Game Design Document (GDD)

## 1. High Concept & Core Loop
**Merge Gun 100: Villain Hunt** is a fast-paced hybrid **Merge + Idle Shooter** set across a 100-stage comic-tactical campaign. Players buy weapons, merge identical tiers on a $5 \times 4$ tactical grid to unlock stronger firearms, and automatically deploy their **top 5 highest-tier guns** against waves of stylized cartoon villains and biome bosses.

### The Core Loop
1. **Earn Gold & Gems** by defeating villains, clearing waves, tapping enemies directly, and collecting passive/offline supply income.
2. **Buy Weapons** into the 20-slot Merge Grid.
3. **Merge Identical Guns** (drag-and-drop or tap-to-merge) to create higher-tier weapons with dramatically higher damage, faster fire rates, and unique firing styles (single, burst, spread, rail).
4. **Auto-Deploy & Fight** as the top 5 guns on the grid automatically aim and fire at incoming villains in the live combat arena.
5. **Clear 100 Stages** across 10 themed sectors, defeating a named **Boss** on every 10th stage.
6. **Upgrade Permanently** in the Armory to accelerate progression and unlock higher starting gun tiers.

---

## 2. Gameplay & Mechanics

### 2.1 Tactical Merge Grid ($5 \times 4$)
* **Capacity:** 20 total slots arranged in 5 columns × 4 rows.
* **Controls:**
  * **Drag-and-Drop:** Drag any gun onto a matching tier to merge it into $Tier + 1$, onto another gun to swap positions, or onto the **Trash/Sell** slot to refund Gold.
  * **Tap-to-Merge:** Tap one gun to select it, then tap a matching gun to merge (mobile-friendly).
  * **Auto-Merge Helper:** One-tap button that automatically finds and merges an available matching pair.
* **Auto-Deployment (`FIRE` Badge):** The game continuously sorts your grid and automatically deploys the **top 5 highest-tier weapons** into the arena's 5 firing lanes.
* **Visual Merge Hints:** When no gun is selected, matching pairs subtly pulse with an emerald glow to guide the player.

### 2.2 Weapon Progression & Economy
* **Gun Scaling:** Each merged tier increases damage multiplicatively, with procedural scaling beyond the named base tiers.
* **Weapon Mastery & Upgrades (Armory):**
  * **Starting Gun Tier (Gems):** Increases the tier of newly purchased guns from the shop.
  * **Weapon Mastery (Gold):** Grants $+15\%$ total damage per level to all deployed guns.
  * **Supply Line Income (Gold):** Boosts passive Gold generation and offline earnings rate.
  * **Critical Calibration (Gems):** Grants $+4\%$ crit chance and $+25\%$ crit damage per level (up to $60\%$ crit chance).
* **Active Play Bonus (Tap-to-Shoot):** Clicking or tapping directly on any villain in the arena deals instant manual tap damage equal to a percentage of your squad's DPS, rewarding active engagement alongside idle play.

### 2.3 100-Stage Campaign & Boss Battles
* **Structure:** 10 Sectors × 10 Stages = **100 Stages**.
* **Regular Stages:** 3 waves of minions and elite villains per stage.
* **Boss Stages (Every 10th Stage):** A single giant, named Boss villain with a dedicated HP bar and a **35-second enrage timer**. If the timer expires, the boss resets.
* **Rewards:**
  * Clearing any stage awards **Gold** and **Gems** (bonus Gems every 5th stage, large Gem payout every 10th stage).
  * Every 5th merged weapon tier also awards bonus Gems.
* **Auto-Advance:** Toggleable switch allowing the squad to automatically march into the next stage upon victory.
* **Persistence & Offline Earnings:** Progress is saved automatically to `localStorage` every 15 seconds. Returning after being away grants up to 8 hours of offline Supply Line gold.

---

## 3. Art Concept & Visual Direction

### 3.1 Aesthetic Theme: "Comic-Tactical Dark Mode"
* **Color Palette:** Deep slate-navy tactical backdrop (`#090d16` / `#111827`) accented with crisp, high-contrast neon HUD highlights:
  * **Sky Blue (`#38bdf8`):** Tactical UI, active `FIRE` squad badges.
  * **Amber (`#f59e0b`):** Gold currency, weapon purchasing, selection highlights.
  * **Emerald (`#10b981`):** Mergeable hints, stage clears, auto-advance.
  * **Rose (`#f43f5e`):** DPS, boss HP bars, villain threat indicators.
  * **Violet (`#a855f7`):** Gems and premium Armory upgrades.
* **Typography:** Clean geometric sans-serif (`Inter`) with bold weights for high readability of damage numbers, tiers, and stage counters.

### 3.2 Stylized Villain Roster (10 Biomes)
Instead of generic targets or geometric shapes, every sector introduces a distinct visual atmosphere and procedurally drawn **cartoon villain archetype** with unique headgear, coats/capes, glowing eyes, and angry eyebrows:

| Sector | Stages | Biome Name | Minion Villain | Sector Boss | Visual Signature |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 1–10 | Street Alley | Alley Goon | **THE SHADOW CAPO** | Dark fedora, slate coat |
| 2 | 11–20 | Bank Vault | Safecracker | **IRON KNUCKLE** | Beanie/helmet, glowing blue visor |
| 3 | 21–30 | Toxic Sewers | Mutant Crook | **BARON SLUDGE** | Gas mask, neon green goggles |
| 4 | 31–40 | Neon Rooftops | Cyber Ninja | **PHANTOM BLADE** | Stealth hood, cyan visor |
| 5 | 41–50 | Lava Foundry | Magma Brute | **INFERNO WARLORD** | Fiery horns, obsidian armor |
| 6 | 51–60 | Frozen Lab | Cryo Agent | **DR. ABSOLUTE** | Ice crystal crown, frosty coat |
| 7 | 61–70 | Sky Fortress | Sky Pirate | **CAPTAIN DREADNOUGHT** | Tricorn/gold crown, crimson coat |
| 8 | 71–80 | Desert Citadel | Sand Assassin | **THE MIRAGE KING** | Golden crown, desert robes |
| 9 | 81–90 | Orbital Station | Void Trooper | **STAR OVERLORD** | Void hood, purple plasma visor |
| 10 | 91–100 | Doomsday Core | Omega Elite | **SUPREME OVERLORD** | Omega horns, rotating golden halo |

### 3.3 Kinesthetics & "Juice"
* **Expressive Hit Reactions:** When struck, villains briefly flash white, squash-and-stretch slightly, and switch from glowing menacing eyes + smirk to **shocked `X` eyes and an `O` mouth**.
* **Particle Bursts:** Merging guns triggers an outward radial spark burst in the weapon's tier color on the grid. Defeating villains spawns themed explosion particles and brief screen shake (heavier for bosses).
* **Floating Combat Text:** Critical hits, manual taps, and gold refunds pop upward and fade cleanly.
* **Web Audio Synthesis:** Zero-asset synthesized sound effects for firing (pitch scales up with weapon tier), merging chimes, purchasing, selling, and stage-clear fanfare.