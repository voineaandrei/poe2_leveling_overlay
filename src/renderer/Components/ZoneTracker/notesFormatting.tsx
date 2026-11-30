import { Fragment, type ReactNode } from 'react';

// Display-only formatting for act/zone notes. The notes text itself is never changed.
//
// Written by hand at the start of a line:
//   # Title        -> heading
//   ! Something    -> important (yellow)
//   OPTIONAL ZONE  -> badge, so a skippable zone is obvious on the first line
// Recognised automatically:
//   [Optional] ... -> whole line dimmed
//   Exit > Ogham Village, Waypoint > ..., Checkpoint > ..., TP > Town, Caravan > ...
//                  -> where to go (cyan), "Exit >" in green
//   2 Passive Points, 10% Cold Res, +20 Life, 30 Spirit, Ascendancy -> permanent rewards (gold)
//   Lvl 2 Skill, Lvl 1 Support                                       -> gem rewards (violet)
//   Kill Beira, kill the final boss... -> what to kill (red), up to the first "," "(" or
//                                         "then/at/for/and/from/in/on" or the end of the line
// Act notes only - where a reward comes from:
//   King In The Mists, Beira, Candlemass...  -> a monster to kill (red)
//   Una's Lute, Final Letter, Venom Draught  -> an item to pick up (green)
//   Flasks lvl: 4, 10, 16, 23                -> "Flasks" in red
// From Client.txt:
//   act notes lines whose reward was received ("You have received ...") -> struck through + ✓

/** "Res" -> "[Rr][Ee][Ss]": case-insensitive words without making the whole regex case-insensitive
 * (destinations must stay case-sensitive: they end at the first lowercase word like "then") */
const ci = (word: string) =>
	word.replace(/[a-z]/gi, (c) => `[${c.toUpperCase()}${c.toLowerCase()}]`);
const anyOf = (words: string[]) => `(?:${words.map(ci).join('|')})`;

const NAV_KEYWORD = anyOf(['Exit', 'Waypoint', 'Checkpoint', 'TP', 'Caravan', 'Portal']);
// A destination is a run of Capitalised words ("Cemetary Of The Eternals", "Well of Souls",
// "Act 2!"), or a single lowercase word ("entrance"). Lowercase words like "then" or "to" end it.
const DESTINATION = String.raw`(?:[A-Z0-9][\w'’!-]*(?:\s+(?:(?:of|the|de)\s+)*[A-Z0-9][\w'’!-]*)*|[a-z][\w'’-]*)`;

const NAV = String.raw`(?<nav>(?<navKeyword>${NAV_KEYWORD}(?:\s*\/\s*${NAV_KEYWORD})*)(?<navArrow>\s*>\s*)(?<navDestination>${DESTINATION}))`;

const GEM_REWARD = String.raw`(?<gemReward>\b${anyOf(['Lvl', 'Level'])}\s*\d+\s+${anyOf(['Skill', 'Support', 'Spirit'])}(?:\s+${ci('Gem')}s?)?\b)`;

const REWARD =
	'(?<reward>' +
	[
		String.raw`\b\d+\s+${ci('Passive')}\s+${ci('Point')}s?\b`,
		String.raw`\b\d+\s+${ci('Weapon')}\s+${ci('Set')}\s+(?:${ci('Passive')}\s+)?${ci('Point')}s?\b`,
		String.raw`[+]?\d+\s?%\s+${anyOf(['Fire', 'Cold', 'Lightning', 'Light', 'Chaos', 'Elemental', 'All'])}\s+${ci('Res')}(?:${ci('istance')}s?)?\b`,
		String.raw`\+\d+\s+${anyOf(['Life', 'Mana', 'Spirit', 'Energy Shield', 'Strength', 'Dexterity', 'Intelligence'])}\b`,
		String.raw`\b\d+\s+${ci('Spirit')}\b`,
		String.raw`\b${ci('Ascendancy')}\b`,
		// Act 4 / Interludes: "+2 Passives", "+5 for each Res or Stat", "5% Increased Max Mana",
		// "Life/Mana Flask Recovery", "3 Exalted Orbs"
		String.raw`\+\d+\s+${ci('Passive')}s?\b`,
		String.raw`\+\d+\s+${ci('for')}\s+${ci('each')}\s+${ci('Res')}\s+${ci('or')}\s+${ci('Stat')}s?\b`,
		String.raw`\b\d+\s?%\s+${ci('Increased')}\s+${anyOf(['Maximum', 'Max'])}\s+${anyOf(['Mana', 'Life', 'Energy Shield'])}\b`,
		String.raw`\b${anyOf(['Life', 'Mana'])}(?:\s*\/\s*${anyOf(['Life', 'Mana'])})?\s+${ci('Flask')}\s+${ci('Recovery')}\b`,
		String.raw`\b\d+\s+${ci('Exalted')}\s+${ci('Orb')}s?\b`,
		// Other permanent rewards named in the act notes
		String.raw`\b${ci('Lesser')}\s+${ci('Jeweller')}'?s(?:\s+${ci('Orb')}s?)?`,
		String.raw`\bChoice\b`,
	].join('|') +
	')';

/** Bosses that give a permanent reward when killed (named in the act notes) */
const MONSTERS_TO_KILL = [
	'Beira',
	'Crowbell',
	'King In The Mists?',
	'Candlemass',
	'Balbala',
	'Kabala',
	'Mighty Silverfist',
	'Ignagduk',
	'Blackjaw',
];
/** Quest items to pick up for a permanent reward */
const ITEMS_TO_PICK_UP = ["Una's Lute", 'Final Letter', 'Venom Draught'];

const nameRegex = (name: string) => name.split(' ').map(ci).join(String.raw`\s+`);
const KILL = String.raw`(?<kill>\b(?:${MONSTERS_TO_KILL.map(nameRegex).join('|')})(?:\s+${ci('Boss')})?\b)`;
const ITEM = String.raw`(?<item>\b(?:${ITEMS_TO_PICK_UP.map(nameRegex).join('|')})\b)`;

/** "Kill Beira", "kill the final boss": the verb and its target, ending before "," "(" or a
 * lowercase linking word ("Kill boss at the end", "kill Hillock then ...") or at the end of the line.
 * The linking words are case-sensitive so names like "King In The Mists" stay whole. */
const KILL_ACTION = String.raw`(?<killAction>\b${ci('Kill')}\b[^,(\n]*?(?=\s*[,(]|\s*$|\s+(?:then|at|for|and|from|in|on)\b))`;

/** "Flasks lvl: 4, 10, 16, 23": the levels to buy new flasks at - the word is shown in red */
const FLASK_LABEL = String.raw`(?<flaskLabel>\b${ci('Flasks')}(?=\s+${anyOf(['lvl', 'cap'])}\b))`;

const INLINE_REGEX = new RegExp([KILL_ACTION, NAV, GEM_REWARD, REWARD, FLASK_LABEL].join('|'), 'g');
/** Act notes also show where each reward comes from */
const ACT_INLINE_REGEX = new RegExp([KILL_ACTION, NAV, GEM_REWARD, REWARD, KILL, ITEM, FLASK_LABEL].join('|'), 'g');

/** Each kind of permanent reward gets its own colour (see index.css); anything else stays gold */
function rewardTypeClass(reward: string): string {
	if (/flask/i.test(reward)) return ''; // "Life/Mana Flask Recovery" is neither life nor mana
	if (/passive|weapon\s+set/i.test(reward)) return 'NoteRewardPassive';
	if (/fire/i.test(reward)) return 'NoteRewardFire';
	if (/cold/i.test(reward)) return 'NoteRewardCold';
	if (/light/i.test(reward)) return 'NoteRewardLightning';
	if (/spirit/i.test(reward)) return 'NoteRewardSpirit';
	if (/life/i.test(reward)) return 'NoteRewardLife';
	if (/mana/i.test(reward)) return 'NoteRewardMana';
	return '';
}

/** Applies the automatic highlights inside one line */
function formatInline(text: string, regex: RegExp = INLINE_REGEX): ReactNode[] {
	const parts: ReactNode[] = [];
	let lastIndex = 0;

	for (const match of text.matchAll(regex)) {
		const groups = match.groups ?? {};
		const index = match.index ?? 0;
		if (index > lastIndex) parts.push(text.slice(lastIndex, index));

		if (groups.nav) {
			// "Exit >" is green, so the way out of the zone stands out
			const isExit = /^exit$/i.test(groups.navKeyword ?? '');
			parts.push(
				<span key={index} className="NoteNav">
					<span className={isExit ? 'NoteNavKeyword NoteNavExit' : 'NoteNavKeyword'}>{groups.navKeyword}</span>
					{isExit ? <span className="NoteNavExit">{groups.navArrow}</span> : groups.navArrow}
					<span className="NoteNavDestination">{groups.navDestination}</span>
				</span>
			);
		} else if (groups.killAction) {
			parts.push(
				<span key={index} className="NoteKill">
					{groups.killAction}
				</span>
			);
		} else if (groups.kill) {
			parts.push(
				<span key={index} className="NoteKill" title="Kill it for the reward">
					{groups.kill}
				</span>
			);
		} else if (groups.item) {
			parts.push(
				<span key={index} className="NoteItem" title="Pick it up for the reward">
					{groups.item}
				</span>
			);
		} else if (groups.flaskLabel) {
			parts.push(
				<span key={index} className="NoteFlask">
					{groups.flaskLabel}
				</span>
			);
		} else if (groups.gemReward) {
			parts.push(
				<span key={index} className="NoteGemReward">
					{groups.gemReward}
				</span>
			);
		} else {
			parts.push(
				<span key={index} className={`NoteReward ${rewardTypeClass(match[0])}`}>
					{match[0]}
				</span>
			);
		}
		lastIndex = index + match[0].length;
	}

	if (lastIndex < text.length) parts.push(text.slice(lastIndex));
	return parts;
}

/** Formats a whole act/zone note for display (keeps line breaks and column alignment).
 * receivedLines = lines whose reward the character already got (matched on the trimmed text).
 * isActNotes = also colour the monsters to kill / items to pick up. */
export function formatNotes(notes: string, receivedLines: string[] = [], isActNotes = false): ReactNode[] {
	const received = new Set(receivedLines);
	const format = (text: string) => formatInline(text, isActNotes ? ACT_INLINE_REGEX : INLINE_REGEX);

	return notes.split('\n').map((line, index) => {
		const lineBreak = index > 0 ? '\n' : '';

		if (line.trim() && received.has(line.trim())) {
			return (
				<Fragment key={index}>
					{lineBreak}
					<span className="NoteReceived" title="Received (from Client.txt)">
						{line}
					</span>
					<span className="NoteReceivedTick"> ✓</span>
				</Fragment>
			);
		}

		const optionalZone = /^\s*OPTIONAL ZONE\b(.*)$/i.exec(line);
		if (optionalZone) {
			return (
				<Fragment key={index}>
					{lineBreak}
					<span className="NoteOptionalZone">OPTIONAL ZONE</span>
					{format(optionalZone[1])}
				</Fragment>
			);
		}

		const heading = /^\s*#\s+(.*)$/.exec(line);
		if (heading) {
			return (
				<Fragment key={index}>
					{lineBreak}
					<span className="NoteHeading">{heading[1]}</span>
				</Fragment>
			);
		}

		const important = /^\s*!\s*(.*)$/.exec(line);
		if (important) {
			return (
				<Fragment key={index}>
					{lineBreak}
					<span className="NoteImportant">{format(important[1])}</span>
				</Fragment>
			);
		}

		if (/^\s*\[optional\]/i.test(line)) {
			return (
				<Fragment key={index}>
					{lineBreak}
					<span className="NoteOptional">{format(line)}</span>
				</Fragment>
			);
		}

		return (
			<Fragment key={index}>
				{lineBreak}
				{format(line)}
			</Fragment>
		);
	});
}
