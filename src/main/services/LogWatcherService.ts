import { BrowserWindow, webContents } from "electron";
import log from "electron-log";
import fs from "fs";
import { objectFactory } from "../objectFactory.js";
import { ipcWebContentsSend } from "../ipc/ipcWrappers.js";

/** How often Client.txt is checked for new lines. fs.watchFile's default is ~5s, which made the
 * overlay lag behind zone changes; a stat() every half second is still practically free. */
const CLIENT_TXT_POLL_INTERVAL_MS = 500;

export class LogWatcherService {
	newZoneRegex: RegExp;
	levelUpRegex: RegExp;
	watchedFilePath: string = "";
	previousFileSize: number;
	/** End of the last read when it stopped in the middle of a line - kept for the next read, so a
	 * line the game was still writing is never cut in two (and missed) */
	pendingBytes: Buffer = Buffer.alloc(0);

	constructor() {
		// Global so we can pick the LAST match when several lines arrive in one read
		this.newZoneRegex = /Generating level (\d+) area "([^"]*)" with seed/g;
		this.levelUpRegex = /is now level (\d+)/g;

		this.previousFileSize = 0;

		log.info("LogWatcherService constructed");
	}

	init() {
		log.info("LogWatcherService initialised");
	}

	// The fs.watchFile is the watcher that gets changes from client.txt
	watchClientTxt(mainWindow: BrowserWindow) {
		log.info("Trying to subscribe to Client.txt");
		const filePathGuess = objectFactory.getSettingsService().getClientTxtPath();

		try {
			this.previousFileSize = fs.statSync(filePathGuess).size;
		} catch (e: any) {
			// TODO shouldn't I just catch whatever error ENONET is separately?
			// This flag basically displays a warning on the UI telling the user to
			// update their client txt path.
			objectFactory.getStateTracker().logWatcherActive = false;

			if (e.code === "ENOENT") {
				log.error(
					`Could not subscribe to client txt changes, wrong client path! ${filePathGuess}`
				);
				return;
			}

			log.error(
				`Could not subscribe to client txt changes, unknown error for path: ${filePathGuess}`,
				e
			);
			return;
		}

		objectFactory.getStateTracker().logWatcherActive = true;
		this.watchedFilePath = filePathGuess;

		// Catch up on rewards received while the overlay wasn't running (only the part of the log
		// written since it last ran), then carry on from the start of the last, maybe half-written line
		const rewardTracker = objectFactory.getRewardTracker();
		rewardTracker.catchUp(filePathGuess, this.previousFileSize);
		this.previousFileSize = Math.min(rewardTracker.getOffset(), this.previousFileSize);
		this.pendingBytes = Buffer.alloc(0);
		log.info("Successfully subscribed to Client.txt");

		// Never keep two watchers on the same file (e.g. after the path is saved again)
		fs.unwatchFile(this.watchedFilePath);
		fs.watchFile(this.watchedFilePath, { interval: CLIENT_TXT_POLL_INTERVAL_MS }, (current, previous) => {
			var data = this.readNewLines(current, previous);

			if (data == null) {
				return;
			}

			// Rewards ("You have received ...") tick lines in the act notes
			const rewardsTicked = objectFactory.getRewardTracker().processLines(data.text, data.endOffset);

			var shouldUpdateZoneTracker = rewardsTicked;
			// handle new zone code
			if (data.zoneCode != "") {
				shouldUpdateZoneTracker =
					objectFactory.getZoneTracker().saveZoneFromCode(data.zoneCode) || rewardsTicked;
			}

			var shouldUpdateLevelTracker;
			if (data.monsterLevel > 0 || data.playerLevel > 0) {
				shouldUpdateLevelTracker = true;
				objectFactory
					.getLevelTracker()
					.savePlayerOrMonsterLevel(data.playerLevel, data.monsterLevel);
			}

			var shouldUpdateGemTracker;
			if (data.playerLevel > 0) {
				shouldUpdateGemTracker = true;
				objectFactory.getGemTracker().setGemSetupFromPlayerLevel(data.playerLevel);
			}

			//send data to the renderer
			if (shouldUpdateZoneTracker) {
				ipcWebContentsSend(
					"zoneUpdatesFromLog",
					mainWindow.webContents,
					objectFactory.getZoneTracker().getZoneDataDto()
				);
			}

			// Update the zone layout images whenever a zone was entered, even if the zone wasn't
			// found (the images are cleared in saveZoneFromCode). Not on every chat line though.
			if (data.zoneCode != "") {
				ipcWebContentsSend(
					"zoneLayoutImageUpdates",
					mainWindow.webContents,
					objectFactory.getZoneTracker().zoneImageFilePaths
				);
			}

			if (shouldUpdateLevelTracker) {
				ipcWebContentsSend(
					"subscribeToLevelUpdates",
					mainWindow.webContents,
					objectFactory.getLevelTracker().getLevelDataDto()
				);
			}

			if (shouldUpdateGemTracker) {
				ipcWebContentsSend(
					"subscribeToGemUpdates",
					mainWindow.webContents,
					objectFactory.getGemTracker().getGemDataDto()
				);
			}
		});
	}

	stopWatching() {
		if (this.watchedFilePath) fs.unwatchFile(this.watchedFilePath);
	}

	readNewLines(current: fs.Stats, previous: fs.Stats) {
		//mtime is I think last changed time?
		if (current.mtime <= previous.mtime) {
			return;
		}

		// Figure out size of the buffer (watchFile already stat'ed the file for us)
		var newFileSize: number = current.size;

		//If the file got smaller it was reset, so we read the whole file
		if (newFileSize < this.previousFileSize) {
			this.previousFileSize = 0;
			this.pendingBytes = Buffer.alloc(0);
		}
		var sizeDiff: number = newFileSize - this.previousFileSize;
		if (sizeDiff <= 0) {
			return;
		}

		var buffer = Buffer.alloc(sizeDiff);

		//read the file and save our place
		var fileDescriptor = fs.openSync(this.watchedFilePath, "r");
		fs.readSync(fileDescriptor, buffer, 0, sizeDiff, this.previousFileSize);
		fs.closeSync(fileDescriptor);

		//update the fileSize for the next loop
		this.previousFileSize = newFileSize;

		// Only handle whole lines; keep a half-written last line until the game finishes it
		const combined = Buffer.concat([this.pendingBytes, buffer]);
		const lastNewline = combined.lastIndexOf(0x0a);
		if (lastNewline === -1) {
			this.pendingBytes = combined;
			return;
		}
		this.pendingBytes = Buffer.from(combined.subarray(lastNewline + 1));

		//read the buffer here
		var data = this.parseBuffer(combined.subarray(0, lastNewline + 1));

		if (data.zoneCode || data.playerLevel || data.monsterLevel) {
			log.info("New lines had data", {
				zoneCode: data.zoneCode,
				playerLevel: data.playerLevel,
				monsterLevel: data.monsterLevel,
			});
		}
		// Position right after the last whole line (where the next read effectively starts)
		return { ...data, endOffset: newFileSize - this.pendingBytes.length };
	}

	parseBuffer(buffer: Buffer) {
		// Set invalid values that we can check against later.
		var playerLevel = 0;
		var monsterLevel = 0;
		var zoneCode = "";

		var newLines = buffer.toString();

		// Several level ups / zone changes can land in one read (e.g. zoning through town):
		// the LAST one is the current state, the old code used the first
		const levelUps = [...newLines.matchAll(this.levelUpRegex)];
		if (levelUps.length > 0) {
			playerLevel = parseInt(levelUps[levelUps.length - 1][1]);
		}

		const newZones = [...newLines.matchAll(this.newZoneRegex)];
		if (newZones.length > 0) {
			const lastZone = newZones[newZones.length - 1];
			monsterLevel = parseInt(lastZone[1]);
			zoneCode = lastZone[2];
		}

		return { playerLevel, monsterLevel, zoneCode, text: newLines };
	}
}
