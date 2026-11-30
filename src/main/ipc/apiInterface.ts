// Extend the 'Window' interface to include all the methods that we put in preload.cts,

import { ActNote, ZoneNote, OverlayPosition } from "../zodSchemas/schemas.js";

// so that in react land we can write 'window.electron.someMethod' with type safety.
declare global {
	interface Window {
		electron: {
			// --- SETTINGS --- //
			subscribeToHotkeys: (callback: (hotkeyEvent: HotkeyEvent) => void) => void;
			getFontScalingFactor: () => Promise<number>;
			getFontSize: () => Promise<number>;
			/** Which game the app is set up for (gem colours only apply to PoE2) */
			getProfileId: () => Promise<"poe1" | "poe2">;
			saveFontSize: (fontSize: number) => void;

			// Overlay opacity / hide-all toggle
			getOverlayOpacity: () => Promise<OverlayOpacityDto>;
			getOverlayFontSizes: () => Promise<OverlayFontSizesDto>;
			saveOverlayFontSizes: (sizes: OverlayFontSizesDto) => void;
			saveOverlayOpacity: (overlayOpacity: OverlayOpacityDto) => void;
			getIsOverlayHidden: () => Promise<boolean>;
			getOverlayVisibility: () => Promise<OverlayVisibilityDto>;
			/** Flips the hide-all state, returns the new value (true = hidden) */
			postToggleOverlayHidden: () => Promise<boolean>;
			/** Lets the click-through overlay accept clicks while hovering the toggle button */
			setMouseInteractive: (interactive: boolean) => void;
			getOverlayToggleButtonPosition: () => Promise<ScreenPositionDto>;
			saveOverlayToggleButtonPosition: (position: ScreenPositionDto) => void;

			// Act notes collapsed/expanded in the zone notes overlay
			getActNotesCollapsed: () => Promise<boolean>;
			/** Un-ticks every received reward of the current character */
			postResetReceivedRewards: () => Promise<ZoneDataDto>;
			/** Flips it, returns the new value (true = collapsed) */
			postToggleActNotesCollapsed: () => Promise<boolean>;

			// Updates from GitHub releases
			getUpdateInfo: () => Promise<UpdateInfoDto>;
			/** Looks for a newer version now */
			postCheckForUpdates: () => Promise<UpdateInfoDto>;
			/** Closes the app and installs the downloaded update (installed version only) */
			postInstallUpdate: () => void;
			subscribeToUpdateInfo: (callback: (updateInfo: UpdateInfoDto) => void) => void;

			// Customisable hotkeys
			getHotkeys: () => Promise<HotkeySettingsDto>;
			/** Saves + re-registers the hotkeys, returns what is now active and what failed */
			saveHotkeys: (hotkeys: HotkeysDto) => Promise<HotkeySettingsDto>;
			/** Turns global hotkeys off while the user is recording a new key combo */
			setHotkeysSuspended: (suspended: boolean) => void;

			// Client.txt tracking
			getIsClientWatcherActive: () => Promise<boolean>;
			getClientPath: () => Promise<string>;
			saveClientPath: (clientTxtPath: string) => Promise<boolean>;

			// Gem Settings
			getGemSettingsState: () => Promise<GemSettingsDto>;
			saveGemSetupsForBuild: (
				saveGemSetupsDto: SaveGemSetupsRequest
			) => Promise<GemSettingsDto>;
			postBuildSelected: (buildName: string) => Promise<GemSettingsDto>;
			postAddNewBuild: (buildName: string) => Promise<GemSettingsDto>;
			postDeleteBuild: (buildName: string) => Promise<GemSettingsDto>;

			// Act Notes Settings
			getActNotesSettingsState: () => Promise<ActNotesSettingsDto>;
			saveActNotesForBuild: (
				saveActNotesDto: SaveActNotesRequest
			) => Promise<ActNotesSettingsDto>;
			postCopyActNotesFromBuild: (
				copyActNotesFromBuildRequest: CopyActNotesFromBuildRequest
			) => Promise<ActNotesSettingsDto>;
			postResetActNoteForAct: (actName: string) => Promise<ActNote>;
			postBuildSelectedFromActNotes: (buildName: string) => Promise<ActNotesSettingsDto>;
			postAddNewBuildFromActNotes: (buildName: string) => Promise<ActNotesSettingsDto>;
			postDeleteBuildFromActNotes: (buildName: string) => Promise<ActNotesSettingsDto>;

			// Zone Notes Settings
			getZoneNotesSettingsState: () => Promise<ZoneNotesSettingsDto>;
			saveZoneNotesForBuild: (
				saveZoneNotesDto: SaveZoneNotesRequest
			) => Promise<ZoneNotesSettingsDto>;
			postCopyZoneNotesFromBuild: (
				copyZoneNotesFromBuildRequest: CopyZoneNotesFromBuildRequest
			) => Promise<ZoneNotesSettingsDto>;
			postResetZoneNoteForZone: (zoneCode: string) => Promise<ZoneNote>;
			postBuildSelectedFromZoneNotes: (buildName: string) => Promise<ZoneNotesSettingsDto>;
			postAddNewBuildFromZoneNotes: (buildName: string) => Promise<ZoneNotesSettingsDto>;
			postDeleteBuildFromZoneNotes: (buildName: string) => Promise<ZoneNotesSettingsDto>;

			// Position Settings
			getSettingsOverlayPositionSettings: () => Promise<OverlayPosition>;
			saveSettingsOverlayPositionSettings: (overlayPosition: OverlayPosition) => void;
			getZoneOverlayPositionSettings: () => Promise<OverlayPosition>;
			saveZoneOverlayPositionSettings: (overlayPosition: OverlayPosition) => void;
			getLayoutImagesOverlayPositionSettings: () => Promise<OverlayPosition>;
			saveLayoutImagesOverlayPositionSettings: (overlayPosition: OverlayPosition) => void;
			getLevelOverlayPositionSettings: () => Promise<OverlayPosition>;
			saveLevelOverlayPositionSettings: (overlayPosition: OverlayPosition) => void;
			getGemOverlayPositionSettings: () => Promise<OverlayPosition>;
			saveGemOverlayPositionSettings: (overlayPosition: OverlayPosition) => void;

			/// --- TRACKERS --- //
			// Zone Tracker
			subscribeToZoneNotesUpdates: (callback: (zoneDataDto: ZoneDataDto) => void) => void;
			getZoneState: () => Promise<ZoneDataDto>;
			postActSelected: (actSelected: string) => Promise<ZoneDataDto>;
			postZoneSelected: (zoneSelectedRequest: ZoneSelectedRequest) => Promise<ZoneDataDto>;

			subscribeToZoneLayoutImageUpdates: (callback: (paths: string[]) => void) => void;
			getLayoutImagePaths: () => Promise<string[]>;

			// Level Tracker
			subscribeToLevelUpdates: (callback: (levelDataDto: LevelDataDto) => void) => void;
			getLevelState: () => Promise<LevelDataDto>;

			// Gem Tracker
			subscribeToGemUpdates: (callback: (gemDataDto: GemDataDto) => void) => void;
			getGemState: () => Promise<GemDataDto>;
			postGemLevelSelected: (gemLevelSelected: number) => Promise<GemDataDto>;
		};
	}
}