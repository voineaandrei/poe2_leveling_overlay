import Store from "electron-store";
import log from "electron-log";
import fs from "fs";
import { objectFactory } from "../objectFactory.js";
import { getProfile } from "../profiles/profiles.js";

// Ticks off permanent rewards in the act notes when Client.txt says a reward was received.
//
// The game writes them in two ways:
//   : You have received 2 Passive Skill Points.//   : SomeCharacter has received +10% to [Resistances|Cold Resistance].
//   : SomeCharacter has received +30 to [Spirit|Spirit].
//   : SomeCharacter has received +20 to maximum Life.
//
// Each reward is matched to a line of the current act's notes with the same kind of reward
// ("Hunting Ground  - Crowbell Boss - 2 Passive Points"), preferring the line that starts with the
// zone the reward came from. Progress is saved per character.
//
// Everything is kept locally (<profile>-rewardProgress.json), including how far into Client.txt we
// have read, so on startup only the part of the log written while the overlay was closed is read.

/** If there is no saved position (first run, or the log was cleared), read this much of the end */
const FIRST_RUN_SCAN_BYTES = 8 * 1024 * 1024;
/** Never read more than this on startup, even after a very long session without the overlay */
const MAX_CATCH_UP_BYTES = 64 * 1024 * 1024;

/** One kind of reward: how to spot it in a log line, and which note lines it can tick */
type RewardKind = {
	inLog: RegExp;
	/** Note lines to tick, best match first */
	inNotes: RegExp[];
};

const NOTES_CHOICE = /\bchoice\b/i;
const NOTES_RES_OR_STAT = /res or stat/i;

// A reward can match several kinds - they are tried in order until one finds a note line
const REWARD_KINDS: RewardKind[] = [
	{
		inLog: /^(?:\d+|an?) Passive Skill Points?/i, // not "Weapon Set Passive Skill Points"
		inNotes: [/\b\d+\s+passive\s+points?\b|\+\d+\s+passives?\b/i],
	},
	{ inLog: /Fire Resistance/i, inNotes: [/\d+\s?%\s+fire\s+res/i] },
	{ inLog: /Cold Resistance/i, inNotes: [/\d+\s?%\s+cold\s+res/i] },
	{ inLog: /Lightning Resistance/i, inNotes: [/\d+\s?%\s+light(?:ning)?\s+res/i] },
	{ inLog: /\bSpirit\b/i, inNotes: [/\b\d+\s+spirit\b/i] },
	{ inLog: /^\+\d+ to maximum Life/i, inNotes: [/\+\d+\s+life\b/i] },
	{ inLog: /maximum Mana/i, inNotes: [/max(?:imum)?\s+mana/i, NOTES_CHOICE] },
	{ inLog: /Flask/i, inNotes: [/flask/i, NOTES_CHOICE] },
	// Small "+5" rewards you choose between (Act 4): resistances or attributes
	{
		inLog: /to (?:all )?\[(?:Resistances|Strength|Dexterity|Intelligence|Attributes)/i,
		inNotes: [NOTES_RES_OR_STAT, NOTES_CHOICE],
	},
	{ inLog: /Ascendancy/i, inNotes: [/\bascendancy\b/i] },
	// Other one-off choices (mana regeneration, charm charges/slot, % maximum life, movement speed...)
	{ inLog: /increased|Charm/i, inNotes: [NOTES_CHOICE] },
];

type CharacterProgress = {
	/** Ticked note lines, as "<act>::<line text>" */
	received: string[];
	/** Log lines already handled, so reading a part of the log twice never ticks a second line */
	seenEvents: string[];
};

/** Where we stopped reading Client.txt, and what was going on at that point */
type LogPosition = {
	filePath: string;
	offset: number;
	character: string;
	zoneCode: string;
	lastNonTownZoneCode: string;
};

type RewardStore = {
	characters: Record<string, CharacterProgress>;
	logPosition?: LogPosition;
};

const NO_CHARACTER = "(unknown character)";

export class RewardTracker {
	private store: Store<RewardStore>;
	private filePath = "";
	private offset = 0;
	private character = NO_CHARACTER;
	private zoneCode = "";
	/** Last zone that wasn't a town - rewards are often handed in in town after the quest zone */
	private lastNonTownZoneCode = "";

	constructor() {
		this.store = new Store<RewardStore>({
			name: `${getProfile().Id}-rewardProgress`,
			defaults: { characters: {} },
		});
	}

	init() {}

	/**
	 * Called when the log watcher starts: reads only what was written to Client.txt since the
	 * overlay last saw it (or the last few MB the very first time).
	 */
	catchUp(filePath: string, fileSize: number) {
		const saved = this.store.get("logPosition");
		let start: number;

		if (saved && saved.filePath === filePath && saved.offset <= fileSize) {
			this.character = saved.character;
			this.zoneCode = saved.zoneCode;
			this.lastNonTownZoneCode = saved.lastNonTownZoneCode;
			start = Math.max(saved.offset, fileSize - MAX_CATCH_UP_BYTES);
		} else {
			// First run, another Client.txt, or the log was cleared
			start = Math.max(0, fileSize - FIRST_RUN_SCAN_BYTES);
		}

		this.filePath = filePath;
		if (start < fileSize) {
			try {
				const buffer = Buffer.alloc(fileSize - start);
				const fd = fs.openSync(filePath, "r");
				fs.readSync(fd, buffer, 0, buffer.length, start);
				fs.closeSync(fd);

				// Starting in the middle of the file: skip the (probably cut in half) first line.
				// A saved offset always sits at the start of a line.
				const from = start > 0 && start !== saved?.offset ? buffer.indexOf(0x0a) + 1 : 0;
				// Only whole lines; a half-written last line is read again by the log watcher
				const to = buffer.lastIndexOf(0x0a) + 1;

				log.info(`RewardTracker: catching up on ${Math.round((fileSize - start) / 1024)} KB of Client.txt`);
				if (to > from) this.processLines(buffer.subarray(from, to).toString(), start + to);
				else this.offset = start;
			} catch (e) {
				log.warn("RewardTracker: could not read Client.txt", e);
				this.offset = fileSize;
			}
		}
		else this.offset = start;
		this.saveLogPosition();
	}

	/** File position (start of a line) up to which Client.txt has been read */
	getOffset(): number {
		return this.offset;
	}

	/**
	 * Feeds whole new Client.txt lines through. endOffset = file position right after them.
	 * Returns true if a reward was ticked.
	 */
	processLines(text: string, endOffset?: number): boolean {
		let ticked = false;
		let contextChanged = false;

		for (const line of text.split(/\r?\n/)) {
			const zone = /Generating level \d+ area "([^"]*)"/.exec(line);
			if (zone) {
				this.zoneCode = zone[1];
				if (!/town|hideout/i.test(this.zoneCode)) this.lastNonTownZoneCode = this.zoneCode;
				contextChanged = true;
				continue;
			}

			const levelUp = /\] : (\S+) \([^)]*\) is now level \d+/.exec(line);
			if (levelUp) {
				if (levelUp[1] !== this.character) contextChanged = true;
				this.character = levelUp[1];
				continue;
			}

			// "You have received ..." or "<character> has received ..."
			const reward = /\] : (?:You have|(\S+) has) received (.+?)\.?\s*$/.exec(line);
			if (reward) {
				if (reward[1]) this.character = reward[1];
				if (this.handleReward(line.trim(), reward[2])) ticked = true;
				contextChanged = true;
			}
		}

		if (endOffset !== undefined) this.offset = endOffset;
		// Save where we are when something worth remembering happened (not on every chat line)
		if (contextChanged) this.saveLogPosition();
		return ticked;
	}

	/** Remembers how far we've read (called on quit too, so nothing is read twice next time) */
	saveLogPosition() {
		if (!this.filePath) return;
		this.store.set("logPosition", {
			filePath: this.filePath,
			offset: this.offset,
			character: this.character,
			zoneCode: this.zoneCode,
			lastNonTownZoneCode: this.lastNonTownZoneCode,
		});
	}

	private handleReward(eventId: string, rewardText: string): boolean {
		const progress = this.getProgress();
		if (progress.seenEvents.includes(eventId)) return false;
		progress.seenEvents = [...progress.seenEvents, eventId].slice(-300);

		const actName = this.getActName(this.zoneCode) ?? this.getActName(this.lastNonTownZoneCode);
		const line = actName ? this.findNoteLine(actName, rewardText, progress) : undefined;
		if (actName && line) {
			progress.received = [...progress.received, `${actName}::${line}`];
			log.info(`RewardTracker: "${rewardText}" ticked "${line}" (${actName})`);
		} else {
			log.info(`RewardTracker: "${rewardText}" - no matching line in the act notes`);
		}

		this.saveProgress(progress);
		return line !== undefined;
	}

	/** Picks the act notes line this reward belongs to, or undefined */
	private findNoteLine(actName: string, rewardText: string, progress: CharacterProgress) {
		const actNote = objectFactory.getZoneTracker().allActNotes.find((n) => n.actName === actName);
		if (!actNote) return undefined;

		const alreadyTicked = new Set(
			progress.received.filter((r) => r.startsWith(`${actName}::`)).map((r) => r.slice(actName.length + 2))
		);
		const lines = actNote.notes
			.split("\n")
			.map((l) => l.trim())
			.filter((l) => l && !alreadyTicked.has(l));

		const zoneNames = [this.zoneCode, this.lastNonTownZoneCode]
			.map((code) => objectFactory.getZoneTracker().zoneReferenceData[code]?.zoneName)
			.filter((name): name is string => !!name);

		for (const kind of REWARD_KINDS.filter((k) => k.inLog.test(rewardText))) {
			for (const pattern of kind.inNotes) {
				const candidates = lines.filter((l) => pattern.test(l));
				if (candidates.length === 0) continue;
				// Prefer the line about the zone the reward came from, else the first one in the list
				return candidates.find((l) => zoneNames.some((zone) => lineIsAboutZone(l, zone))) ?? candidates[0];
			}
		}
		return undefined;
	}

	private getActName(zoneCode: string): string | undefined {
		if (!zoneCode) return undefined;
		const known = objectFactory.getZoneTracker().zoneReferenceData[zoneCode]?.act;
		if (known) return known;
		// Towns aren't in the reference data: "G1_town" -> "Act 1", "P2_Town" -> "Interludes"
		const act = /^G(\d+)_/.exec(zoneCode);
		if (act) return `Act ${act[1]}`;
		if (/^P\d+_/.test(zoneCode)) return "Interludes";
		return undefined;
	}

	/** Note lines ticked for this act, for the current character */
	getReceivedLinesForAct(actName: string): string[] {
		return this.getProgress()
			.received.filter((r) => r.startsWith(`${actName}::`))
			.map((r) => r.slice(actName.length + 2));
	}

	getCharacterName(): string {
		return this.character;
	}

	/** Clears the ticks of the current character */
	resetCurrentCharacter() {
		const progress = this.getProgress();
		this.saveProgress({ ...progress, received: [] });
	}

	private getProgress(): CharacterProgress {
		const progress = this.store.get("characters")[this.character];
		return {
			received: progress?.received ?? [],
			seenEvents: progress?.seenEvents ?? [],
		};
	}

	private saveProgress(progress: CharacterProgress) {
		this.store.set("characters", { ...this.store.get("characters"), [this.character]: progress });
	}
}

/** "Hunting Ground  - Crowbell Boss - ..." is about the zone "Hunting Grounds" */
function lineIsAboutZone(line: string, zoneName: string): boolean {
	const normalise = (s: string) => s.toLowerCase().replace(/^the\s+/, "").trim();
	const place = normalise(line.split(" - ")[0]);
	const zone = normalise(zoneName);
	return place.length >= 4 && (zone.startsWith(place) || place.startsWith(zone));
}
