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

	/** Show/hide each element the way it was left last time */
	init() {
		const saved = objectFactory.getSettingsService().getOverlayVisibility();
		this.zoneNotesOpen = saved.zoneNotes;
		this.layoutImagesOpen = saved.layoutImages;
		this.levelTrackerOpen = saved.levelTracker;
		this.gemTrackerOpen = saved.gemTracker;
		this.overlayHidden = saved.overlayHidden;
	}

	/** Remember what is shown/hidden, so it survives restarts and updates */
	saveOverlayVisibility() {
		objectFactory.getSettingsService().saveOverlayVisibility({
			zoneNotes: this.zoneNotesOpen,
			layoutImages: this.layoutImagesOpen,
			levelTracker: this.levelTrackerOpen,
			gemTracker: this.gemTrackerOpen,
			overlayHidden: this.overlayHidden,
		});
	}

	getOverlayVisibility(): OverlayVisibilityDto {
		return {
			zoneNotes: this.zoneNotesOpen,
			layoutImages: this.layoutImagesOpen,
			levelTracker: this.levelTrackerOpen,
			gemTracker: this.gemTrackerOpen,
		};
	}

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
