import { BrowserWindow } from 'electron';
import { LogWatcherService } from './LogWatcherService.js';
import { DEFAULT_HOTKEYS, DEFAULT_OVERLAY_VISIBILITY, Hotkeys, OverlayVisibility, OverlayFontSizes, OverlayOpacity, OverlayPosition, ScreenPosition } from '../zodSchemas/schemas.js';
import { objectFactory } from '../objectFactory.js';

export class SettingsService {

	constructor() { }

	init() { }
	
	getFontSize(): number {
		return objectFactory.getStoreService().getGlobalSetting('fontSize') 
	}

	saveFontSize(fontSize: number) {
		objectFactory.getStoreService().setGlobalSetting('fontSize', fontSize);
	}

	getOverlayOpacity(): OverlayOpacity {
		return objectFactory.getStoreService().getGlobalSetting('overlayBackgroundOpacity');
	}

	saveOverlayOpacity(overlayOpacity: OverlayOpacity) {
		const clamp = (n: number) => (Number.isFinite(Number(n)) ? Math.min(1, Math.max(0, Number(n))) : 0.7);
		objectFactory.getStoreService().setGlobalSetting('overlayBackgroundOpacity', {
			zoneNotes: clamp(overlayOpacity.zoneNotes),
			layoutImages: clamp(overlayOpacity.layoutImages),
			levelTracker: clamp(overlayOpacity.levelTracker),
			gemTracker: clamp(overlayOpacity.gemTracker),
		});
	}

	getHotkeys(): Hotkeys {
		return { ...DEFAULT_HOTKEYS, ...objectFactory.getStoreService().getGlobalSetting('hotkeys') };
	}

	saveHotkeys(hotkeys: Hotkeys) {
		const clean = { ...DEFAULT_HOTKEYS };
		for (const key of Object.keys(DEFAULT_HOTKEYS) as (keyof Hotkeys)[]) {
			if (typeof hotkeys[key] === 'string') clean[key] = hotkeys[key].trim();
		}
		objectFactory.getStoreService().setGlobalSetting('hotkeys', clean);
	}

	getOverlayFontSizes(): OverlayFontSizes {
		const saved = objectFactory.getStoreService().getGlobalSetting('overlayFontSizes');
		return {
			zoneNotes: saved?.zoneNotes ?? 0,
			levelTracker: saved?.levelTracker ?? 0,
			gemTracker: saved?.gemTracker ?? 0,
		};
	}

	saveOverlayFontSizes(sizes: OverlayFontSizes) {
		// 0 = use the main font size, otherwise keep it in a sane range
		const clean = (n: number) => (Number(n) > 0 ? Math.min(72, Math.max(6, Math.round(Number(n)))) : 0);
		objectFactory.getStoreService().setGlobalSetting('overlayFontSizes', {
			zoneNotes: clean(sizes.zoneNotes),
			levelTracker: clean(sizes.levelTracker),
			gemTracker: clean(sizes.gemTracker),
		});
	}

	getOverlayVisibility(): OverlayVisibility {
		const saved = objectFactory.getStoreService().getGlobalSetting('overlayVisibility');
		return { ...DEFAULT_OVERLAY_VISIBILITY, ...saved };
	}

	saveOverlayVisibility(visibility: OverlayVisibility) {
		objectFactory.getStoreService().setGlobalSetting('overlayVisibility', { ...visibility });
	}

	getActNotesCollapsed(): boolean {
		return objectFactory.getStoreService().getGlobalSetting('actNotesCollapsed') ?? false;
	}

	saveActNotesCollapsed(collapsed: boolean) {
		objectFactory.getStoreService().setGlobalSetting('actNotesCollapsed', collapsed);
	}

	getOverlayToggleButtonPosition(): ScreenPosition {
		return objectFactory.getStoreService().getGlobalSetting('overlayToggleButtonPosition');
	}

	saveOverlayToggleButtonPosition(position: ScreenPosition) {
		objectFactory.getStoreService().setGlobalSetting('overlayToggleButtonPosition', {
			x: position.x,
			y: position.y,
		});
	}

	getClientTxtPath(): string {
		return objectFactory.getStoreService().getGameSetting('clientTxtPath');
	}

	saveClientTxtPath(
		newPath: string,
		mainWindow: BrowserWindow,
		logWatcher: LogWatcherService
	): boolean {
		objectFactory.getStoreService().setGameSetting('clientTxtPath', newPath);

		// Always re-subscribe, so changing an already-working path takes effect straight away
		logWatcher.stopWatching();
		logWatcher.watchClientTxt(mainWindow);

		//Return the result
		return objectFactory.getStateTracker().logWatcherActive;
	}

	getBuildName(): string {
		return objectFactory.getStoreService().getGameSetting('buildName');
	}

	saveBuildName(buildName: string) {
		objectFactory.getStoreService().setGameSetting('buildName', buildName);
	}

	getSettingsOverlayPositionSettings(): OverlayPosition {
		return objectFactory.getStoreService().getGameSetting('uiSettings').settingsOverlayPosition;
	}

	saveSettingsOverlayPositionSettings(newSettings: OverlayPosition) {
		objectFactory.getStoreService().setGameSetting('uiSettings.settingsOverlayPosition', newSettings);
	}

	getZoneOverlayPositionSettings(): OverlayPosition {
		return objectFactory.getStoreService().getGameSetting('uiSettings.zoneTrackerPosition');
	}

	saveZoneOverlayPositionSettings(newSettings: OverlayPosition) {
		objectFactory.getStoreService().setGameSetting('uiSettings.zoneTrackerPosition', newSettings);
	}

	getLayoutImagesOverlayPositionSettings(): OverlayPosition {
		return objectFactory.getStoreService().getGameSetting('uiSettings.layoutImagesTrackerPosition');
	}

	saveLayoutImagesOverlayPositionSettings(newSettings: OverlayPosition) {
		objectFactory.getStoreService().setGameSetting('uiSettings.layoutImagesTrackerPosition', newSettings);
	}

	getLevelOverlayPositionSettings(): OverlayPosition {
		return objectFactory.getStoreService().getGameSetting('uiSettings.levelTrackerPosition');
	}

	saveLevelOverlayPositionSettings(newSettings: OverlayPosition) {
		objectFactory.getStoreService().setGameSetting('uiSettings.levelTrackerPosition', newSettings);
	}

	getGemOverlayPositionSettings(): OverlayPosition {
		return objectFactory.getStoreService().getGameSetting('uiSettings.gemTrackerPosition');
	}

	saveGemOverlayPositionSettings(newSettings: OverlayPosition) {
		objectFactory.getStoreService().setGameSetting('uiSettings.gemTrackerPosition', newSettings);
	}
}
