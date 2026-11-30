// Regenerates src/renderer/data/poe2Gems.json - gem name -> "<kind>:<attribute>", used to colour
// gem names in the overlay (str = red, dex = green, int = blue, hybrids get both colours).
//   kind      = "support" | "skill" | "spirit"   (skill and spirit gems are shown in bold)
//   attribute = "str" | "dex" | "int" | "dex-int" ...  (empty for item/ascendancy granted skills,
//               which are kept only so their words aren't mistaken for supports: "Salvo" in "Freezing Salvo")
//
// Data comes from RePoE (extracted from the PoE2 game files): https://repoe-fork.github.io/poe2/
// Run after a game patch:   node scripts/updatePoe2Gems.mjs

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_URL = 'https://repoe-fork.github.io/poe2/skill_gems.min.json';
const OUTPUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'renderer', 'data', 'poe2Gems.json');

const ATTRIBUTES = [
	['strength', 'str'],
	['dexterity', 'dex'],
	['intelligence', 'int'],
];

const response = await fetch(SOURCE_URL);
if (!response.ok) throw new Error(`Download failed: ${response.status} ${SOURCE_URL}`);
const skillGems = await response.json();

const COLOURS = { r: 'str', g: 'dex', b: 'int' };

const KINDS = { support: 'support', active: 'skill', spirit: 'spirit' };

/** name -> { kind, attribute, rank } - when a name appears more than once, the highest rank wins */
const gems = new Map();

for (const gem of Object.values(skillGems)) {
	const name = gem.base_item?.display_name?.trim();
	if (!name || name.startsWith('[') || name === 'Coming Soon') continue;

	const kind = KINDS[gem.gem_type] ?? 'skill';
	// The game's own gem colour wins: r/g/b = one attribute. Only white ("w") gems are real hybrids,
	// whose attributes come from the requirement split (e.g. 50 dex / 50 int). Note that single-colour
	// gems can still have a split like 60 dex / 40 int (Chance to Freeze is green, not hybrid).
	const weights = gem.requirement_weights ?? {};
	const attribute =
		COLOURS[gem.color] ??
		ATTRIBUTES.filter(([key]) => (weights[key] ?? 0) > 0)
			.map(([, short]) => short)
			.join('-');

	// Prefer: a real gem with attributes > one you can craft > supports (a name like "Unleash"
	// is both a support and a staff skill; in build notes it means the support)
	const rank = (attribute ? 4 : 0) + ((gem.crafting_level ?? 0) > 0 ? 2 : 0) + (kind === 'support' ? 1 : 0);
	const existing = gems.get(name);
	if (!existing || rank > existing.rank) gems.set(name, { kind, attribute, rank });
}

const sorted = Object.fromEntries(
	[...gems.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([name, { kind, attribute }]) => [name, `${kind}:${attribute}`])
);

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, JSON.stringify(sorted, null, '\t') + '\n');

const counts = {};
for (const value of Object.values(sorted)) counts[value] = (counts[value] ?? 0) + 1;
console.log(`Wrote ${Object.keys(sorted).length} gems to ${OUTPUT}`, counts);
