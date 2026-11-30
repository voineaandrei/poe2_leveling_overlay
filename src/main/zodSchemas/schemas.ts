import { z } from "zod";

// We define Zod schemas here becuase it makes validation & defaults easy,
// and we also export types based on these schemas so that we can add type safety
// everywhere (eg StoreService's getSetting() has type safety on the key provided
// and output)

// --- Type nesting helper --- //
// Since nested keys in stores are accessed with dot notation (eg .get('key.subkey')) this wrapper
// allows the user to get a collection of all keys in the store, including nested keys, for type
// checking.

// Limit recursion depth to prevent TS from infinite expansion
type DecrementDepth<D extends number> =
	D extends 5 ? 4 :
	D extends 4 ? 3 :
	D extends 3 ? 2 :
	D extends 2 ? 1 :
	D extends 1 ? 0 : 0;

// Recursive helper: build dot-separated key paths up to Depth
export type NestedKeys<T, Depth extends number = 3> = (
	[Depth] extends [never]
	? never
	: T extends object
	? {
		[K in keyof T & string]:
		| K
		| (T[K] extends object
			? `${K}.${NestedKeys<T[K], DecrementDepth<Depth>>}`
			: never);
	}[keyof T & string]
	: never
);

// Resolve type of a dot path
export type DeepValue<T, Path extends string> = Path extends `${infer K}.${infer Rest}`
	? K extends keyof T
	? DeepValue<T[K], Rest>
	: never
	: Path extends keyof T
	? T[Path]
	: never;

// --- Type schemas for the GlobalSettings store --- //
export const ProfileId = z.enum(["poe1", "poe2"]);

// Background opacity (0 - 1) for each overlay element, set from General Settings.
// Only the grey background fades - text always stays fully visible.
export const OverlayOpacityZodSchema = z.object({
	zoneNotes: z.number().min(0).max(1),
	layoutImages: z.number().min(0).max(1),
	levelTracker: z.number().min(0).max(1),
	gemTracker: z.number().min(0).max(1),
});

// Font size for each overlay box; 0 = use the main "Font Size" setting
export const OverlayFontSizesZodSchema = z.object({
	zoneNotes: z.number().default(0),
	levelTracker: z.number().default(0),
	gemTracker: z.number().default(0),
});

export const ScreenPositionZodSchema = z.object({
	x: z.number(),
	y: z.number(),
});

// Global hotkeys, in Electron accelerator format (e.g. "Ctrl+Alt+S"). Editable in General Settings.
export const DEFAULT_HOTKEYS = {
	toggleAllOverlays: "Ctrl+Alt+Capslock",
	toggleSettings: "Ctrl+Alt+S",
	toggleZoneNotes: "Ctrl+Alt+Z",
	toggleLayoutImages: "Ctrl+Alt+I",
	toggleLevelTracker: "Ctrl+Alt+L",
	toggleGemTracker: "Ctrl+Alt+G",
	toggleActNotes: "Ctrl+Alt+N",
};

export const HotkeysZodSchema = z.object({
	toggleAllOverlays: z.string().default(DEFAULT_HOTKEYS.toggleAllOverlays),
	toggleSettings: z.string().default(DEFAULT_HOTKEYS.toggleSettings),
	toggleZoneNotes: z.string().default(DEFAULT_HOTKEYS.toggleZoneNotes),
	toggleLayoutImages: z.string().default(DEFAULT_HOTKEYS.toggleLayoutImages),
	toggleLevelTracker: z.string().default(DEFAULT_HOTKEYS.toggleLevelTracker),
	toggleGemTracker: z.string().default(DEFAULT_HOTKEYS.toggleGemTracker),
	toggleActNotes: z.string().default(DEFAULT_HOTKEYS.toggleActNotes),
});

// Which overlay elements are shown (hotkeys / tray / toggle button). Saved so they come back the
// same after a restart or an update.
export const DEFAULT_OVERLAY_VISIBILITY = {
	zoneNotes: true,
	layoutImages: true,
	levelTracker: false,
	gemTracker: true,
	// Master switch: everything hidden at once
	overlayHidden: false,
};

export const OverlayVisibilityZodSchema = z.object({
	zoneNotes: z.boolean().default(DEFAULT_OVERLAY_VISIBILITY.zoneNotes),
	layoutImages: z.boolean().default(DEFAULT_OVERLAY_VISIBILITY.layoutImages),
	levelTracker: z.boolean().default(DEFAULT_OVERLAY_VISIBILITY.levelTracker),
	gemTracker: z.boolean().default(DEFAULT_OVERLAY_VISIBILITY.gemTracker),
	overlayHidden: z.boolean().default(DEFAULT_OVERLAY_VISIBILITY.overlayHidden),
});

export const GlobalSettingsZodSchema = z.object({
	version: z.number().default(1),
	selectedProfile: z.enum(["poe1", "poe2"]).default("poe2"),
	fontSize: z.number().default(11),
	overlayBackgroundOpacity: OverlayOpacityZodSchema.default({
		zoneNotes: 0.7,
		layoutImages: 0.7,
		levelTracker: 0.7,
		gemTracker: 0.7,
	}),
	// Position of the always-visible "Hide/Show overlay" button
	overlayToggleButtonPosition: ScreenPositionZodSchema.default({ x: 545, y: 4 }),
	hotkeys: HotkeysZodSchema.default({ ...DEFAULT_HOTKEYS }),
	overlayFontSizes: OverlayFontSizesZodSchema.default({ zoneNotes: 0, levelTracker: 0, gemTracker: 0 }),
	// Act notes folded away in the zone notes overlay
	actNotesCollapsed: z.boolean().default(false),
	overlayVisibility: OverlayVisibilityZodSchema.default({ ...DEFAULT_OVERLAY_VISIBILITY }),
});

export type GlobalSettings = z.infer<typeof GlobalSettingsZodSchema>;
export type OverlayOpacity = z.infer<typeof OverlayOpacityZodSchema>;
export type ScreenPosition = z.infer<typeof ScreenPositionZodSchema>;
export type Hotkeys = z.infer<typeof HotkeysZodSchema>;
export type OverlayFontSizes = z.infer<typeof OverlayFontSizesZodSchema>;
export type HotkeyAction = keyof Hotkeys;
export type OverlayVisibility = z.infer<typeof OverlayVisibilityZodSchema>;
export type ProfileId = z.infer<typeof ProfileId>;

// --- Type schemas for the GameSettings store --- //
export const LastSessionStateZodSchema = z.object({
	zoneCode: z.string(),
	playerLevel: z.number(),
	monsterLevel: z.number(),
});

export const OverlayPositionZodSchema = z.object({
	x: z.number(),
	y: z.number(),
	height: z.string(),
	width: z.string(),
});

export const UiSettingsZodSchema = z.object({
	settingsOverlayPosition: OverlayPositionZodSchema,
	zoneTrackerPosition: OverlayPositionZodSchema,
	layoutImagesTrackerPosition: OverlayPositionZodSchema,
	levelTrackerPosition: OverlayPositionZodSchema,
	gemTrackerPosition: OverlayPositionZodSchema,
});

export const GameSettingsZodSchema = z.object({
	version: z.number(),
	clientTxtPath: z.string(),
	buildName: z.string(),
	lastSessionState: LastSessionStateZodSchema,
	uiSettings: UiSettingsZodSchema,
});

// Default settings for each profile
// ! These need to basically be exactly the same shape as GameSettingsZodSchema !
export const DefaultPoE1GameSettings = GameSettingsZodSchema.extend({
	version: z.number().default(1),
	clientTxtPath: z
		.string()
		.default("C:/SteamLibrary/steamapps/common/Path of Exile/logs/Client.txt"),
	buildName: z.string().default("Default"),
	lastSessionState: LastSessionStateZodSchema.default({
		zoneCode: "1_1_1",
		monsterLevel: 1,
		playerLevel: 1,
	}),
	uiSettings: UiSettingsZodSchema.default({
		settingsOverlayPosition: { x: 665, y: 221, height: "358px", width: "611px" },
		zoneTrackerPosition: { x: 22, y: 24, height: "263px", width: "516px" },
		layoutImagesTrackerPosition: { x: 58, y: 405, height: "200px", width: "400px" },
		levelTrackerPosition: { x: 61, y: 632, height: "19px", width: "335px" },
		gemTrackerPosition: { x: 0, y: 377, height: "53px", width: "516px" },
	}),
});

export const DefaultPoE2GameSettings = GameSettingsZodSchema.extend({
	version: z.number().default(1),
	clientTxtPath: z
		.string()
		.default("C:/SteamLibrary/steamapps/common/Path of Exile 2/logs/Client.txt"),
	buildName: z.string().default("Default"),
	lastSessionState: LastSessionStateZodSchema.default({
		zoneCode: "G1_1",
		monsterLevel: 1,
		playerLevel: 1,
	}),
	uiSettings: UiSettingsZodSchema.default({
		settingsOverlayPosition: { x: 665, y: 221, height: "358px", width: "611px" },
		zoneTrackerPosition: { x: 22, y: 24, height: "263px", width: "516px" },
		layoutImagesTrackerPosition: { x: 58, y: 405, height: "200px", width: "400px" },
		levelTrackerPosition: { x: 61, y: 632, height: "19px", width: "335px" },
		gemTrackerPosition: { x: 0, y: 377, height: "53px", width: "516px" },
	}),
});

export type GameSettings = z.infer<typeof GameSettingsZodSchema>;
export type LastSessionState = z.infer<typeof LastSessionStateZodSchema>;
export type UiSettings = z.infer<typeof UiSettingsZodSchema>;
export type OverlayPosition = z.infer<typeof OverlayPositionZodSchema>;

// --- Type schemas for the Builds store --- //
export const GemSetupZodSchema = z.object({
	level: z.number(),
	gemLinks: z.array(z.string()),
	gemSources: z.array(z.string()),
});

// User can choose whether to have notes updated on app update (lock or unlock)
// There are some cases where a note cannot be unlocked, eg if a user creates a custom note
export const LockNoteOptionZodSchema = z.enum(["unlocked", "locked", "lockedCannotUnlock"]);

export const ZoneNoteZodSchema = z.object({
	lockNoteOption: LockNoteOptionZodSchema,
	zoneCode: z.string(),
	zoneName: z.string(),
	notes: z.string(),
});

export const ActNoteZodSchema = z.object({
	lockNoteOption: LockNoteOptionZodSchema,
	actName: z.string(),
	notes: z.string(),
});

export const GemBuildZodSchema = z.object({
	changedByUser: z.boolean(),
	gemSetups: z.array(GemSetupZodSchema),
});

export const BuildZodSchema = z.object({
	buildName: z.string(),
	gemBuild: GemBuildZodSchema,
	actNotes: z.array(ActNoteZodSchema),
	zoneNotes: z.array(ZoneNoteZodSchema),
});

// Builds are stored in a dict like BuildStore.builds["buildName"] = Build
export const BuildStoreZodSchema = z.object({
	version: z.number().default(1),
	builds: z.record(z.string(), BuildZodSchema),
});

export type BuildStore = z.infer<typeof BuildStoreZodSchema>;
export type Build = z.infer<typeof BuildZodSchema>;
export type GemBuild = z.infer<typeof GemBuildZodSchema>;
export type GemSetup = z.infer<typeof GemSetupZodSchema>;
export type ActNote = z.infer<typeof ActNoteZodSchema>;
export type ZoneNote = z.infer<typeof ZoneNoteZodSchema>;
export type LockNoteOption = z.infer<typeof LockNoteOptionZodSchema>;


export const DefaultGemBuild = GemBuildZodSchema.extend({
	changedByUser: z.boolean().default(true),
	gemSetups: z.array(GemSetupZodSchema).default(
		[
			{
				level: 1,
				gemLinks: [],
				gemSources: []
			}
		]
	),
});

// --- Zone Reference Data --- //

export const zoneReferenceZodSchema = z.object({
	act: z.string(),
	zoneName: z.string(),
});

export const ZoneReferenceDataZodSchema = z.record(z.string(), zoneReferenceZodSchema);

export type ZoneCodeToZoneReference = z.infer<typeof ZoneReferenceDataZodSchema>;
export type ZoneReference = z.infer<typeof zoneReferenceZodSchema>;

// --- Default Zone Notes --- //

export const DefaultZoneNotesZodSchema = z.object({
	actNotes: z.array(ActNoteZodSchema),
	zoneNotes: z.array(ZoneNoteZodSchema),
});

export type DefaultActAndZoneNotes = z.infer<typeof DefaultZoneNotesZodSchema>;
