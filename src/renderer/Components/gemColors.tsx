import type { ReactNode } from 'react';
import poe2Gems from '../data/poe2Gems.json';

/** "<kind>:<attribute>" from poe2Gems.json, e.g. "support:str", "skill:dex-int", "spirit:int".
 * An empty attribute ("skill:") = item/ascendancy skill: recognised, but not coloured. */
type GemInfo = string;

const KIND_LABELS: Record<string, string> = { support: 'Support gem', skill: 'Skill gem', spirit: 'Spirit gem' };
const ATTRIBUTE_LABELS: Record<string, string> = { str: 'Str', dex: 'Dex', int: 'Int' };

const ROMAN_SUFFIX = /\s+(?:I{1,3}|IV|V)$/i;

/** Shorthands people use in build notes -> real gem name (without the I/II/III tier) */
const ABBREVIATIONS: Record<string, string> = {
	'conc area': 'Concentrated Area',
	'conc. area': 'Concentrated Area',
	'mag area': 'Magnified Area',
	'ele arm': 'Elemental Armament',
	'ele arms': 'Elemental Armament',
	'ele armament': 'Elemental Armament',
	'ele focus': 'Elemental Focus',
	'pro duration': 'Prolonged Duration',
	'prolonged dur': 'Prolonged Duration',
	'window of opp': 'Window of Opportunity',
	'window of opps': 'Window of Opportunity',
	'proj acc': 'Projectile Acceleration',
	'proj accel': 'Projectile Acceleration',
	'proj decel': 'Projectile Deceleration',
	'comp duration': 'Compressed Duration',
	'cd recovery': 'Cooldown Recovery',
	'cdr': 'Cooldown Recovery',
	'swift aff': 'Swift Affliction',
	'controlled destro': 'Controlled Destruction',
	'cold pen': 'Cold Penetration',
	'fire pen': 'Fire Penetration',
	'light pen': 'Lightning Penetration',
	'lightning pen': 'Lightning Penetration',
	// skill gems
	'l arrow': 'Lightning Arrow',
	'l rod': 'Lightning Rod',
	'hoi': 'Herald of Ice',
	'hot': 'Herald of Thunder',
	'hoa': 'Herald of Ash',
};

/** lower-cased name (full, without tier, or abbreviation) -> attribute */
const lookup = new Map<string, GemInfo>();
/** lower-cased abbreviation -> full gem name shown instead (e.g. "conc area" -> "Concentrated Area") */
const fullNames = new Map<string, string>();

for (const [name, attribute] of Object.entries(poe2Gems as Record<string, GemInfo>)) {
	const lower = name.toLowerCase();
	lookup.set(lower, attribute);
	// "Rapid Attacks I" also matches plain "Rapid Attacks"
	const withoutTier = lower.replace(ROMAN_SUFFIX, '');
	if (withoutTier !== lower && !lookup.has(withoutTier)) lookup.set(withoutTier, attribute);
}
for (const [abbreviation, fullName] of Object.entries(ABBREVIATIONS)) {
	const attribute = lookup.get(fullName.toLowerCase());
	if (attribute) {
		lookup.set(abbreviation, attribute);
		fullNames.set(abbreviation, fullName);
	}
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// One regex for every name, longest first so "Magnified Area II" wins over shorter names.
// Optional tier suffix so "Ele Arm II" is coloured as a whole.
const GEM_REGEX = new RegExp(
	`(?<![\\p{L}\\p{N}'])(${[...lookup.keys()]
		.sort((a, b) => b.length - a.length)
		.map(escapeRegex)
		.join('|')})(?:\\s+(?:I{1,3}|IV|V))?(?![\\p{L}\\p{N}'])`,
	'giu'
);

function gemInfoFor(matchedName: string): GemInfo | undefined {
	const isSingleWord = !/\s/.test(matchedName);
	// Single words like "Flow", "Fork" or "Freeze" only count when written as a name (capitalised),
	// otherwise ordinary sentences would light up
	if (isSingleWord && matchedName[0] !== matchedName[0].toUpperCase()) return undefined;
	// Herald shorthands must be written "HoI" / "HoT" / "HoA" ("Hot" is just a word)
	if (/^ho[ita]$/i.test(matchedName) && !/^Ho[ITA]$/.test(matchedName)) return undefined;
	return lookup.get(matchedName.toLowerCase());
}

/**
 * Splits a line of notes into text and coloured gem names: strength = red, dexterity = green,
 * intelligence = blue, hybrid gems get both colours. All gems are bold; skill and spirit gems are
 * also italic, so they stand out from their supports. Known abbreviations ("Conc Area", "Ele Arm II"...) are replaced by
 * the full gem name.
 */
export function colorizeGems(text: string): ReactNode[] {
	const parts: ReactNode[] = [];
	let lastIndex = 0;

	for (const match of text.matchAll(GEM_REGEX)) {
		const info = gemInfoFor(match[1]);
		if (!info || match.index === undefined) continue;
		const [kind, attribute] = info.split(':');
		// Item/ascendancy skills are matched only so their words can't be mistaken for supports
		if (!attribute) continue;

		if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));
		// Abbreviations are shown with the full gem name, keeping the tier: "Mag Area I" -> "Magnified Area I"
		const fullName = fullNames.get(match[1].toLowerCase());
		const tier = match[0].slice(match[1].length);
		const description = `${KIND_LABELS[kind] ?? 'Gem'} - ${attribute
			.split('-')
			.map((a) => ATTRIBUTE_LABELS[a] ?? a)
			.join('/')}${fullName ? ` (written as "${match[0]}")` : ''}`;
		parts.push(
			<span
				key={match.index}
				className={`GemName GemName--${attribute} GemName--kind-${kind}${attribute.includes('-') ? ' GemName--hybrid' : ''}`}
				title={description}
			>
				{fullName ? fullName + tier : match[0]}
			</span>
		);
		lastIndex = match.index + match[0].length;
	}

	if (lastIndex < text.length) parts.push(text.slice(lastIndex));
	return parts;
}
