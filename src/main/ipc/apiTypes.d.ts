// Have to register all of these types globally so that I can use them in preload.cts
// I tried many things and this was the only way :(

/** Mapping from channel name to return type sent from Main->Renderer */
type channelReturnTypeMapping = {
	// --- SETTINGS --- //
	// Position Settings
	getSettingsOverlayPositionSettings: OverlayPosition;
	saveSettingsOverlayPositionSettings: void;
	getZoneOverlayPositionSettings: OverlayPosition;
	saveZoneOverlayPositionSettings: void;
	getLayoutImagesOverlayPositionSettings: OverlayPosition;
	saveLayoutImagesOverlayPositionSettings: void;
	getLevelOverlayPositionSettings: OverlayPosition;
	saveLevelOverlayPositionSettings: void;
	getGemOverlayPositionSettings: OverlayPosition;
	saveGemOverlayPositionSettings: void;

	getFontScalingFactor: number;
	getProfileId: "poe1" | "poe2";
	getFontSize: number;
	saveFontSize: number;

	// Overlay opacity / hide-all toggle
	getOverlayOpacity: OverlayOpacityDto;
	getOverlayFontSizes: OverlayFontSizesDto;
	saveOverlayFontSizes: void;
	saveOverlayOpacity: void;
	getIsOverlayHidden: boolean;
	getOverlayVisibility: OverlayVisibilityDto;
	postToggleOverlayHidden: boolean;
	setMouseInteractive: void;
	getOverlayToggleButtonPosition: ScreenPositionDto;
	saveOverlayToggleButtonPosition: void;

	// Customisable hotkeys
	getHotkeys: HotkeySettingsDto;
	getActNotesCollapsed: boolean;
	postResetReceivedRewards: ZoneDataDto;
	postToggleActNotesCollapsed: boolean;
	saveHotkeys: HotkeySettingsDto;
	setHotkeysSuspended: void;

	getClientPath: string;
	saveClientPath: boolean;
	getIsClientWatcherActive: boolean;

	Hotkeys: HotkeyEvent;

	// Updates
	getUpdateInfo: UpdateInfoDto;
	postCheckForUpdates: UpdateInfoDto;
	postInstallUpdate: void;
	updateInfo: UpdateInfoDto;

	// Gem Settings
	getGemSettingsState: GemSettingsDto;
	postBuildSelected: GemSettingsDto;
	postAddNewBuild: GemSettingsDto;
	postDeleteBuild: GemSettingsDto;
	saveGemSetupsForBuild: GemSettingsDto;

	// Act Notes Settings
	getActNotesSettingsState: ActNotesSettingsDto;
	saveActNotesForBuild: ActNotesSettingsDto;
	postCopyActNotesFromBuild: ActNotesSettingsDto;
	postResetActNoteForAct: ActNote; // Send back the default Act Note, DON'T reset the whole screen
	postBuildSelectedFromActNotes: ActNotesSettingsDto;
	postAddNewBuildFromActNotes: ActNotesSettingsDto;
	postDeleteBuildFromActNotes: ActNotesSettingsDto;

	// Zone Notes Settings
	getZoneNotesSettingsState: ZoneNotesSettingsDto;
	saveZoneNotesForBuild: ZoneNotesSettingsDto;
	postCopyZoneNotesFromBuild: ZoneNotesSettingsDto;
	postResetZoneNoteForZone: ZoneNote; // Send back the default Zone Note, DON'T reset the whole screen
	postBuildSelectedFromZoneNotes: ZoneNotesSettingsDto;
	postAddNewBuildFromZoneNotes: ZoneNotesSettingsDto;
	postDeleteBuildFromZoneNotes: ZoneNotesSettingsDto;

	// --- TRACKERS --- //
	// Zone Tracker
	zoneUpdatesFromLog: ZoneDataDto;
	getZoneState: ZoneDataDto;
	postActSelected: ZoneDataDto;
	postZoneSelected: ZoneDataDto;

	zoneLayoutImageUpdates: string[];
	getLayoutImagePaths: string[];

	// Level Tracker
	subscribeToLevelUpdates: LevelDataDto;
	getLevelState: LevelDataDto;

	// Gem Tracker
	subscribeToGemUpdates: GemDataDto;
	getGemState: GemDataDto;
	postGemLevelSelected: GemDataDto;
};

/** Mapping from channel name to request type sent from Renderer->Main */
type channelRequestTypeMapping = {
	// --- SETTINGS --- //
	// Position Settings
	saveSettingsOverlayPositionSettings: OverlayPosition;
	saveZoneOverlayPositionSettings: OverlayPosition;
	saveLayoutImagesOverlayPositionSettings: OverlayPosition;
	saveLevelOverlayPositionSettings: OverlayPosition;
	saveGemOverlayPositionSettings: OverlayPosition;

	saveFontSize: number;

	saveOverlayOpacity: OverlayOpacityDto;
	saveOverlayFontSizes: OverlayFontSizesDto;
	setMouseInteractive: boolean;
	saveOverlayToggleButtonPosition: ScreenPositionDto;
	saveHotkeys: HotkeysDto;
	setHotkeysSuspended: boolean;

	saveClientPath: string;

	postBuildSelected: string;
	postAddNewBuild: string;
	postDeleteBuild: string;
	saveGemSetupsForBuild: SaveGemSetupsRequest;

	postBuildSelectedFromActNotes: string;
	saveActNotesForBuild: SaveActNotesRequest;
	postCopyActNotesFromBuild: CopyActNotesFromBuildRequest;
	postResetActNoteForAct: string;
	postAddNewBuildFromActNotes: string;
	postDeleteBuildFromActNotes: string;

	postBuildSelectedFromZoneNotes: string;
	saveZoneNotesForBuild: SaveZoneNotesRequest;
	postCopyZoneNotesFromBuild: CopyZoneNotesFromBuildRequest;
	postResetZoneNoteForZone: string;
	postAddNewBuildFromZoneNotes: string;
	postDeleteBuildFromZoneNotes: string;

	// --- TRACKERS --- //
	// Zone Tracker
	postZoneSelected: ZoneSelectedRequest;
	postActSelected: string;

	// Gem Tracker
	postGemLevelSelected: number;
};

// --- Settings --- //
/** Is there a newer version on GitHub? (see UpdateService) */
type UpdateInfoDto = {
	currentVersion: string;
	/** Newer version found on GitHub, null = none (or not checked yet) */
	latestVersion: string | null;
	/** Release page to download it from */
	releaseUrl: string;
	/** Installed version: the update is downloaded, "Restart to update" installs it */
	readyToInstall: boolean;
	/** The portable exe can't update itself - the user downloads the new one */
	isPortable: boolean;
	/** False when running from source (npm run dev) - nothing is checked */
	canCheck: boolean;
	checking: boolean;
	/** Last check failed (e.g. no internet), "" = fine */
	error: string;
};

type HotkeyEvent = {
	hotkey:
	| "ToggleSettings"
	| "ToggleZoneNotes"
	| "ToggleLayoutImages"
	| "ToggleLevelTracker"
	| "ToggleGemTracker"
	| "ToggleAllOverlays"
	| "ToggleActNotes";
	value: boolean;
};

/** Which overlay elements are shown (saved between restarts) */
type OverlayVisibilityDto = {
	zoneNotes: boolean;
	layoutImages: boolean;
	levelTracker: boolean;
	gemTracker: boolean;
};

type OverlayOpacityDto = {
	zoneNotes: number;
	layoutImages: number;
	levelTracker: number;
	gemTracker: number;
};

type HotkeyAction =
	| "toggleAllOverlays"
	| "toggleSettings"
	| "toggleZoneNotes"
	| "toggleLayoutImages"
	| "toggleLevelTracker"
	| "toggleGemTracker"
	| "toggleActNotes";

/** Electron accelerator per action, e.g. "Ctrl+Alt+S" ("" = no hotkey) */
type HotkeysDto = Record<HotkeyAction, string>;

type HotkeySettingsDto = {
	hotkeys: HotkeysDto;
	defaults: HotkeysDto;
	/** Actions whose hotkey Windows refused (already used by another app, or invalid) */
	failed: HotkeyAction[];
};

/** Font size per overlay box, 0 = use the main font size */
type OverlayFontSizesDto = {
	zoneNotes: number;
	levelTracker: number;
	gemTracker: number;
};

type ScreenPositionDto = {
	x: number;
	y: number;
};

type SaveGemSetupsRequest = {
	buildName: string;
	allGemSetups: GemSetup[];
};

type GemSettingsDto = {
	buildName: string;
	allBuildNames: string[];
	allGemSetupLevels: number[];
	allGemSetups: GemSetup[];
};

type SaveActNotesRequest = {
	buildName: string;
	allActNotes: ActNote[];
};

type CopyActNotesFromBuildRequest = {
	buildName: string;
	buildToCopyName: string;
};

type ActNotesSettingsDto = {
	buildName: string;
	allBuildNames: string[],
	allActNotes: ActNote[];
};

type SaveZoneNotesRequest = {
	buildName: string;
	allZoneNotes: ZoneNote[];
};

type CopyZoneNotesFromBuildRequest = {
	buildName: string;
	buildToCopyName: string;
};

type ZoneNotesSettingsDto = {
	buildName: string;
	allBuildNames: string[],
	allZoneNotes: ZoneNote[];
};

// --- Trackers --- //
type ZoneSelectedRequest = {
	zoneSelected: string;
	actSelected: string;
};

type ZoneDataDto = {
	act: string;
	zone: string;
	zoneCode: string;
	allActs: string[];
	allZonesInAct: string[];
	actNotes: string;
	zoneNotes: string;
	/** Act notes lines whose reward was received ("You have received ..." in Client.txt) */
	receivedActNoteLines: string[];
};

type LevelDataDto = {
	playerLevel: number;
	monsterLevel: number;
	expMulti: number;
};

type GemDataDto = {
	allGemSetupLevels: number[];
	gemSetupLevel: number;
	gemLinks: string[];
};