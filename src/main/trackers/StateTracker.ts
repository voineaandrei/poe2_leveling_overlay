import { objectFactory } from '../objectFactory.js';

// Class to basically track state that shows in the front end, eg the current zone,
// current player/monster level, current gem setup, etc.
export class StateTracker {
	settingsOpen: boolean = false;
	zoneNotesOpen: boolean = true;
	layoutImagesOpen: boolean = true;
	// Hidden by default, toggle with its hotkey (Ctrl+Alt+L)
	levelTrackerOpen: boolean = false;
	gemTrackerOpen: boolean = true;

	// Master switch: hides every overlay element at once (hotkey / toggle button / tray)
	overlayHidden: boolean = false;

	logWatcherActive: boolean = false;

	constructor() { }

	init() {}

	saveSessionState() {
		objectFactory.getStoreService().setGameSetting('lastSessionState',
			{
				zoneCode: objectFactory.getZoneTracker().zoneCode,
				playerLevel: objectFactory.getLevelTracker().playerLevel,
				monsterLevel: objectFactory.getLevelTracker().monsterLevel
			}
		)
	}

	getIsClientWatcherActive(): boolean {
		return this.logWatcherActive;
	}
}
