import {
	app,
	BrowserWindow,
	globalShortcut,
	shell,
	Menu,
	screen,
	Tray,
	nativeImage,
} from "electron";
import log from "electron-log";
import { OVERLAY_WINDOW_OPTS, OverlayController } from "electron-overlay-window";
import path from "path";
import { LogWatcherService } from "./services/LogWatcherService.js";
import { getDesktopIconPath, getPreloadPath, getUIPath, isDev } from "./pathResolver.js";
import { objectFactory } from "./objectFactory.js";
import { getProfile } from "./profiles/profiles.js";
import { ipcMainHandle, ipcWebContentsSend } from "./ipc/ipcWrappers.js";
import { DEFAULT_HOTKEYS, HotkeyAction } from "./zodSchemas/schemas.js";
import { updateService } from "./services/UpdateService.js";

// Only allow one instance of the app
if (!app.requestSingleInstanceLock()) {
	log.info("Another instance of the app is already running, quitting this one.");
	app.quit();
}

log.info("App starting...");

// Basically remove the scale factor people use on windows - we only need to scale font size
// not the whole window, so this stops padding etc from taking up the whole screen.
app.commandLine.appendSwitch("high-dpi-support", "1");
app.commandLine.appendSwitch("force-device-scale-factor", "1");

app.whenReady().then(async () => {
	await objectFactory.getMigrationService().MigrateOnStartup();

	setTimeout(
		createWindow,
		process.platform === "linux" ? 1000 : 0 // https://github.com/electron/electron/issues/16809
	);
});

// Remember how far Client.txt was read, so next start only reads what's new
app.on("before-quit", () => {
	objectFactory.getRewardTracker().saveLogPosition();
});

let tray: Tray | undefined;

/** (Re)builds the tray menu - called again whenever the hide-all state changes so the label
 * always says what clicking it will do. */
function buildTrayMenu(mainWindow: BrowserWindow) {
	if (!tray) return;
	const hotkeys = objectFactory.getSettingsService().getHotkeys();
	const hotkeyLabel = (accelerator: string) => (accelerator ? ` (${accelerator})` : "");
	tray.setContextMenu(
		Menu.buildFromTemplate([
			...updateTrayItems(),
			{
				label:
					(objectFactory.getStateTracker().overlayHidden ? "Show Overlay" : "Hide Overlay") +
					hotkeyLabel(hotkeys.toggleAllOverlays),
				click: () => {
					toggleOverlayHidden(mainWindow);
				},
			},
			{
				// Always reachable from here, even if the settings hotkey is broken/clashing
				label: "Open Settings" + hotkeyLabel(hotkeys.toggleSettings),
				click: () => {
					if (objectFactory.getStateTracker().overlayHidden) {
						toggleOverlayHidden(mainWindow);
					}
					setSettingsOpen(mainWindow, true);
				},
			},
			{ type: "separator" },
			{
				label: "Switch To PoE1",
				click: () => {
					objectFactory.switchProfile("poe1");
				},
			},
			{
				label: "Switch To PoE2",
				click: () => {
					objectFactory.switchProfile("poe2");
				},
			},
			{
				label: "Quit",
				click: () => {
					app.quit();
				},
			},
		])
	);
}

/** "Restart to update" / "Download" at the top of the tray menu when a newer version exists */
function updateTrayItems(): Electron.MenuItemConstructorOptions[] {
	const update = updateService.getUpdateInfo();
	if (!update.canCheck) return []; // running from source
	let item: Electron.MenuItemConstructorOptions;
	if (update.readyToInstall) {
		// Installs silently, then starts the overlay again
		item = {
			label: `Restart to update to v${update.latestVersion}`,
			click: () => updateService.installNow(),
		};
	} else if (update.latestVersion && update.isPortable) {
		item = {
			label: `Download v${update.latestVersion}`,
			click: () => shell.openExternal(update.releaseUrl),
		};
	} else if (update.latestVersion) {
		item = { label: `Downloading v${update.latestVersion}...`, enabled: false };
	} else if (update.checking) {
		item = { label: "Checking for updates...", enabled: false };
	} else {
		item = {
			label: `Check for updates (v${update.currentVersion})`,
			click: () => void updateService.check(),
		};
	}
	return [item, { type: "separator" }];
}

/** The overlay is click-through unless settings are open. Mouse moves are always forwarded to
 * the renderer so the Hide/Show button can detect hover and ask to become clickable. */
function applyMouseIgnore(mainWindow: BrowserWindow) {
	if (objectFactory.getStateTracker().settingsOpen) {
		mainWindow.setIgnoreMouseEvents(false);
	} else {
		mainWindow.setIgnoreMouseEvents(true, { forward: true });
	}
}

function sendHotkeyEvent(mainWindow: BrowserWindow, hotkey: HotkeyEvent["hotkey"], value: boolean) {
	ipcWebContentsSend("Hotkeys", mainWindow.webContents, { hotkey, value });
}

function setSettingsOpen(mainWindow: BrowserWindow, open: boolean) {
	objectFactory.getStateTracker().settingsOpen = open;
	sendHotkeyEvent(mainWindow, "ToggleSettings", open);
	applyMouseIgnore(mainWindow);
}

/** Hide or show every overlay element at once. Returns the new state (true = hidden). */
function toggleOverlayHidden(mainWindow: BrowserWindow, fromOverlayButton = false): boolean {
	const stateTracker = objectFactory.getStateTracker();
	stateTracker.overlayHidden = !stateTracker.overlayHidden;
	stateTracker.saveOverlayVisibility();

	// Hiding everything also closes settings, otherwise the window would keep eating clicks
	if (stateTracker.overlayHidden && stateTracker.settingsOpen) {
		setSettingsOpen(mainWindow, false);
	}

	sendHotkeyEvent(mainWindow, "ToggleAllOverlays", stateTracker.overlayHidden);
	buildTrayMenu(mainWindow);

	// Clicking the on-screen button steals focus from the game - hand it straight back.
	if (fromOverlayButton && !stateTracker.settingsOpen) {
		applyMouseIgnore(mainWindow);
		try {
			OverlayController.focusTarget();
		} catch (e) {
			log.warn("Could not refocus game window", e);
		}
	}

	return stateTracker.overlayHidden;
}

/** After any build change, reload everything that depends on the build and push it to the
 * overlay, so gem setups, act notes and zone notes always show the same build. */
function reloadBuildAndBroadcast(mainWindow: BrowserWindow, buildName: string) {
	objectFactory.getSettingsService().saveBuildName(buildName);
	objectFactory.getGemTracker().loadGemSetup(buildName);
	objectFactory.getGemTracker()
		.setGemSetupFromPlayerLevel(objectFactory.getLevelTracker().playerLevel);
	objectFactory.getZoneTracker().loadActNotes();
	objectFactory.getZoneTracker().loadZoneNotes();

	ipcWebContentsSend(
		"subscribeToGemUpdates",
		mainWindow.webContents,
		objectFactory.getGemTracker().getGemDataDto()
	);
	ipcWebContentsSend(
		"zoneUpdatesFromLog",
		mainWindow.webContents,
		objectFactory.getZoneTracker().getZoneDataDto()
	);
}

async function createWindow() {
	// Set up the tray
	const trayImage = nativeImage.createFromPath(getDesktopIconPath());
	if (trayImage.isEmpty()) log.info("Tray image failed to load, tray icon will not display!");

	tray = new Tray(trayImage);
	tray.setToolTip(`Path Of Levelling 2 v${app.getVersion()}`);
	// A left click opens the menu too (Windows only does it on right click), so
	// "Restart to update" is one click away
	tray.on("click", () => tray?.popUpContextMenu());

	// Set up main window
	const mainWindow = new BrowserWindow({
		...OVERLAY_WINDOW_OPTS,
		icon: trayImage,
		webPreferences: {
			preload: path.join(getPreloadPath()),
		},
	});

	// Prevent opening new windows within the app - open in browser instead
	// eg. links to documentation
	mainWindow.webContents.on("will-navigate", (event, url) => {
		// Check if the URL is outside our app
		const currentHost = new URL(mainWindow.webContents.getURL()).host;
		const requestedHost = new URL(url).host;

		if (requestedHost && requestedHost !== currentHost) {
			event.preventDefault(); // Prevent default navigation within the app
			shell.openExternal(url); // Open in external browser
		}
	});

	if (isDev()) {
		mainWindow.loadURL("http://localhost:5123");
		mainWindow.webContents.openDevTools({ mode: "detach", activate: false });
	} else {
		mainWindow.loadFile(path.join(getUIPath()));
	}

	log.info("Attaching to window:", getProfile().windowName);
	OverlayController.attachByTitle(mainWindow, getProfile().windowName);
	buildTrayMenu(mainWindow);

	// This basically runs the loop of read lines, save state, post state to renderer,
	// rinse and repeat.
	objectFactory.getLogWatcherService().watchClientTxt(mainWindow);

	createIPCEventListeners(mainWindow, objectFactory.getLogWatcherService());

	registerGlobalHotkeys(mainWindow);

	// New version on GitHub: tell the overlay (settings) and update the tray menu
	updateService.onChange((updateInfo) => {
		if (!mainWindow.isDestroyed()) ipcWebContentsSend("updateInfo", mainWindow.webContents, updateInfo);
		buildTrayMenu(mainWindow);
		tray?.setToolTip(
			`Path Of Levelling 2 v${app.getVersion()}` +
				(updateInfo.latestVersion ? ` - v${updateInfo.latestVersion} available` : "")
		);
	});
	updateService.start();

	OverlayController.events.addListener("focus", async () => {
		// When the overlay gains focus, if the user had settings open (i.e. window
		// is interactable), the overlay will be recreated WITHOUT interaction.
		// So, we sleep to wait for window to be created then enable interaction.
		await new Promise((f) => setTimeout(f, 100));
		applyMouseIgnore(mainWindow);
	});

	// The overlay library also resets mouse handling on attach (dropping mouse forwarding)
	OverlayController.events.addListener("attach", async () => {
		await new Promise((f) => setTimeout(f, 100));
		applyMouseIgnore(mainWindow);
	});

	// Uh still unfamiliar with this package so just logging all events
	if (isDev()) LogOverlayEventCalls(mainWindow);
}

function createIPCEventListeners(mainWindow: BrowserWindow, logWatcher: LogWatcherService) {
	ipcMainHandle("getFontScalingFactor", async (_) => {
		const { width, height } = screen.getPrimaryDisplay().workAreaSize;
		return height / 1080; // return a scaling factor to scale up text with resolution
	});

	ipcMainHandle("getProfileId", async (_) => {
		return getProfile().Id;
	});

	ipcMainHandle("getFontSize", async (_) => {
		return objectFactory.getSettingsService().getFontSize();
	});

	ipcMainHandle("saveFontSize", async (_, fontSize) => {
		objectFactory.getSettingsService().saveFontSize(fontSize);
		return objectFactory.getSettingsService().getFontSize();
	});

	// Overlay opacity
	ipcMainHandle("getOverlayFontSizes", async (_) => {
		return objectFactory.getSettingsService().getOverlayFontSizes();
	});

	ipcMainHandle("saveOverlayFontSizes", async (_, sizes) => {
		objectFactory.getSettingsService().saveOverlayFontSizes(sizes);
	});

	ipcMainHandle("getOverlayOpacity", async (_) => {
		return objectFactory.getSettingsService().getOverlayOpacity();
	});

	ipcMainHandle("saveOverlayOpacity", async (_, overlayOpacity) => {
		objectFactory.getSettingsService().saveOverlayOpacity(overlayOpacity);
	});

	// Updates
	ipcMainHandle("getUpdateInfo", async (_) => updateService.getUpdateInfo());
	ipcMainHandle("postCheckForUpdates", async (_) => updateService.check());
	ipcMainHandle("postInstallUpdate", async (_) => updateService.installNow());

	// Hide/show the whole overlay
	ipcMainHandle("getIsOverlayHidden", async (_) => {
		return objectFactory.getStateTracker().overlayHidden;
	});

	// Which elements were shown when the overlay was last closed
	ipcMainHandle("getOverlayVisibility", async (_) => {
		return objectFactory.getStateTracker().getOverlayVisibility();
	});

	ipcMainHandle("postToggleOverlayHidden", async (_) => {
		return toggleOverlayHidden(mainWindow, true);
	});

	// Renderer asks for clicks while the mouse is over the toggle button
	ipcMainHandle("setMouseInteractive", async (_, interactive) => {
		if (interactive) {
			mainWindow.setIgnoreMouseEvents(false);
		} else {
			applyMouseIgnore(mainWindow);
		}
	});

	ipcMainHandle("postResetReceivedRewards", async (_) => {
		objectFactory.getRewardTracker().resetCurrentCharacter();
		const zoneData = objectFactory.getZoneTracker().getZoneDataDto();
		ipcWebContentsSend("zoneUpdatesFromLog", mainWindow.webContents, zoneData);
		return zoneData;
	});

	ipcMainHandle("getActNotesCollapsed", async (_) => {
		return objectFactory.getSettingsService().getActNotesCollapsed();
	});

	ipcMainHandle("postToggleActNotesCollapsed", async (_) => {
		return toggleActNotesCollapsed(mainWindow);
	});

	// Customisable hotkeys
	ipcMainHandle("getHotkeys", async (_) => {
		return getHotkeySettings();
	});

	ipcMainHandle("saveHotkeys", async (_, hotkeys) => {
		objectFactory.getSettingsService().saveHotkeys(hotkeys);
		registerGlobalHotkeys(mainWindow);
		return getHotkeySettings();
	});

	// While the user records a new combo, the old hotkeys must not fire (or eat the keys)
	ipcMainHandle("setHotkeysSuspended", async (_, suspended) => {
		if (suspended) {
			globalShortcut.unregisterAll();
		} else {
			registerGlobalHotkeys(mainWindow);
		}
	});

	ipcMainHandle("getOverlayToggleButtonPosition", async (_) => {
		return objectFactory.getSettingsService().getOverlayToggleButtonPosition();
	});

	ipcMainHandle("saveOverlayToggleButtonPosition", async (_, position) => {
		objectFactory.getSettingsService().saveOverlayToggleButtonPosition(position);
	});

	// Handle events from the General Settings overlay
	ipcMainHandle("getClientPath", async (_) => {
		return objectFactory.getSettingsService().getClientTxtPath();
	});

	ipcMainHandle("saveClientPath", async (_, clientTxtPath) => {
		var result = objectFactory
			.getSettingsService()
			.saveClientTxtPath(clientTxtPath, mainWindow, logWatcher);
		return result;
	});

	ipcMainHandle("getIsClientWatcherActive", async (_) => {
		return objectFactory.getStateTracker().getIsClientWatcherActive();
	});

	// Handle events from the Zone Tracker
	ipcMainHandle("getZoneState", async (_, args) => {
		ipcWebContentsSend(
			"zoneLayoutImageUpdates",
			mainWindow.webContents,
			objectFactory.getZoneTracker().zoneImageFilePaths
		);

		return objectFactory.getZoneTracker().getZoneDataDto();
	});

	ipcMainHandle("postActSelected", async (_, actSelected) => {
		objectFactory.getZoneTracker().saveZoneFromActName(actSelected);
		ipcWebContentsSend(
			"zoneLayoutImageUpdates",
			mainWindow.webContents,
			objectFactory.getZoneTracker().zoneImageFilePaths
		);
		return objectFactory.getZoneTracker().getZoneDataDto();
	});

	ipcMainHandle("postZoneSelected", async (event, zoneSelectedRequest) => {
		console.log("Updating zone from zoneSelectedRequest:", zoneSelectedRequest);
		// Update zone based on zone and act selected
		objectFactory
			.getZoneTracker()
			.saveZoneFromZoneNameAndActName(
				zoneSelectedRequest.zoneSelected,
				zoneSelectedRequest.actSelected
			);

		// Send updated layout images
		ipcWebContentsSend(
			"zoneLayoutImageUpdates",
			mainWindow.webContents,
			objectFactory.getZoneTracker().zoneImageFilePaths
		);

		// Return updated zone data
		return objectFactory.getZoneTracker().getZoneDataDto();
	});

	ipcMainHandle("getLayoutImagePaths", async (_) => {
		return objectFactory.getZoneTracker().zoneImageFilePaths;
	});

	// Handle events from the level tracker
	ipcMainHandle("getLevelState", async (_, args) => {
		return objectFactory.getLevelTracker().getLevelDataDto();
	});

	// Handle events from the gem tracker
	ipcMainHandle("getGemState", async (_) => {
		return objectFactory.getGemTracker().getGemDataDto();
	});

	ipcMainHandle("postGemLevelSelected", async (_, gemLevelSelected) => {
		objectFactory.getGemTracker().setGemSetupFromPlayerLevel(gemLevelSelected);
		return objectFactory.getGemTracker().getGemDataDto();
	});

	// --- Handle events from the gem SETTINGS --- //
	ipcMainHandle("getGemSettingsState", async (_, args) => {
		return objectFactory.getGemTracker().getGemSettingsDto();
	});

	ipcMainHandle("postBuildSelected", async (_, buildName) => {
		// Reload gems AND act/zone notes for the new build (previously only gems were reloaded,
		// so the overlay kept showing the old build's notes)
		reloadBuildAndBroadcast(mainWindow, buildName);

		// Return the updated state to Gem Tracker Settings component
		return objectFactory.getGemTracker().getGemSettingsDto();
	});

	ipcMainHandle("postAddNewBuild", async (_, buildName) => {
		// Save the new (empty) build, then load it everywhere - including act/zone notes, which
		// previously stayed on the old build's notes after adding a build from the Gems page
		objectFactory.getGemTracker().saveNewBuild(buildName);
		reloadBuildAndBroadcast(mainWindow, buildName);

		// Return the updated state to Gem Tracker Settings component
		return objectFactory.getGemTracker().getGemSettingsDto();
	});

	ipcMainHandle("postDeleteBuild", async (_, buildName) => {
		// Delete the build & load Default everywhere
		objectFactory.getGemTracker().deleteBuild(buildName);
		reloadBuildAndBroadcast(mainWindow, "Default");

		// Return the updated state to Gem Tracker Settings component
		return objectFactory.getGemTracker().getGemSettingsDto();
	});

	ipcMainHandle("saveGemSetupsForBuild", async (_, request) => {
		// Set the current build
		objectFactory.getSettingsService().saveBuildName(request.buildName);

		// Save the new build
		objectFactory.getGemTracker().saveGemBuild(request.buildName, request.allGemSetups);
		objectFactory.getGemTracker().loadGemSetup(request.buildName);
		objectFactory.getGemTracker()
			.setGemSetupFromPlayerLevel(objectFactory.getLevelTracker().playerLevel);

		// Send the updated state to the Gem Tracker component
		ipcWebContentsSend(
			"subscribeToGemUpdates",
			mainWindow.webContents,
			objectFactory.getGemTracker().getGemDataDto()
		);

		// Return the updated state to Gem Tracker Settings component
		return objectFactory.getGemTracker().getGemSettingsDto();
	});

	// --- Handle events from the Act Notes SETTINGS --- //
	ipcMainHandle("getActNotesSettingsState", async (_, args) => {
		return objectFactory.getZoneTracker().getActNotesSettingsDto();
	});

	ipcMainHandle("postBuildSelectedFromActNotes", async (_, buildName) => {
		objectFactory.getSettingsService().saveBuildName(buildName);
		objectFactory.getGemTracker().loadGemSetup(buildName);
		objectFactory.getGemTracker()
			.setGemSetupFromPlayerLevel(objectFactory.getLevelTracker().playerLevel);
		objectFactory.getZoneTracker().loadActNotes();
		objectFactory.getZoneTracker().loadZoneNotes();

		// Send the updated state to the Gem Tracker component (gem tracker also cares about
		// build change)
		ipcWebContentsSend(
			"subscribeToGemUpdates",
			mainWindow.webContents,
			objectFactory.getGemTracker().getGemDataDto()
		);

		// Send the updated state to the Zone Tracker component
		ipcWebContentsSend(
			"zoneUpdatesFromLog",
			mainWindow.webContents,
			objectFactory.getZoneTracker().getZoneDataDto()
		);

		// Return the updated state to Act Notes Settings component
		return objectFactory.getZoneTracker().getActNotesSettingsDto();
	});

	ipcMainHandle("postAddNewBuildFromActNotes", async (_, buildName) => {
		// Set the current build
		objectFactory.getSettingsService().saveBuildName(buildName);

		// Save the new build & load it
		objectFactory.getGemTracker().saveNewBuild(buildName);
		objectFactory.getGemTracker().loadGemSetup(buildName);
		objectFactory.getGemTracker()
			.setGemSetupFromPlayerLevel(objectFactory.getLevelTracker().playerLevel);
		objectFactory.getZoneTracker().loadActNotes();
		objectFactory.getZoneTracker().loadZoneNotes();

		// Send the updated state to the Gem Tracker component (gem tracker also cares about
		// build change)
		ipcWebContentsSend(
			"subscribeToGemUpdates",
			mainWindow.webContents,
			objectFactory.getGemTracker().getGemDataDto()
		);

		// Send the updated state to the Zone Tracker component
		ipcWebContentsSend(
			"zoneUpdatesFromLog",
			mainWindow.webContents,
			objectFactory.getZoneTracker().getZoneDataDto()
		);

		// Return the updated state to Act Notes Settings component
		return objectFactory.getZoneTracker().getActNotesSettingsDto();
	});

	ipcMainHandle("postDeleteBuildFromActNotes", async (_, buildName) => {
		// Set to default
		objectFactory.getSettingsService().saveBuildName("Default");

		// Delete the build & load Default
		objectFactory.getGemTracker().deleteBuild(buildName);
		objectFactory.getGemTracker().loadGemSetup("Default");
		objectFactory.getGemTracker()
			.setGemSetupFromPlayerLevel(objectFactory.getLevelTracker().playerLevel);
		objectFactory.getZoneTracker().loadActNotes();
		objectFactory.getZoneTracker().loadZoneNotes();

		// Send the updated state to the Gem Tracker component (gem tracker also cares about
		// build change)
		ipcWebContentsSend(
			"subscribeToGemUpdates",
			mainWindow.webContents,
			objectFactory.getGemTracker().getGemDataDto()
		);

		// Send the updated state to the Zone Tracker component
		ipcWebContentsSend(
			"zoneUpdatesFromLog",
			mainWindow.webContents,
			objectFactory.getZoneTracker().getZoneDataDto()
		);

		// Return the updated state to Act Notes Settings component
		return objectFactory.getZoneTracker().getActNotesSettingsDto();
	});

	ipcMainHandle("saveActNotesForBuild", async (_, request) => {
		// Set the current build
		objectFactory.getSettingsService().saveBuildName(request.buildName);

		// Save the new build
		objectFactory.getZoneTracker().saveActNotes(request.buildName, request.allActNotes);

		// Send the updated state to the Gem Tracker component (gem tracker also cares about
		// build change)
		ipcWebContentsSend(
			"subscribeToGemUpdates",
			mainWindow.webContents,
			objectFactory.getGemTracker().getGemDataDto()
		);

		// Send the updated state to the Zone Tracker component
		ipcWebContentsSend(
			"zoneUpdatesFromLog",
			mainWindow.webContents,
			objectFactory.getZoneTracker().getZoneDataDto()
		);

		// Return the updated state to Act Notes Settings component
		return objectFactory.getZoneTracker().getActNotesSettingsDto();
	});

	ipcMainHandle("postCopyActNotesFromBuild", async (_, request) => {
		// Set the current build
		objectFactory.getSettingsService().saveBuildName(request.buildName);

		// Copy the act notes to the current build
		objectFactory.getZoneTracker().CopyActNotesFromBuild(request.buildName, request.buildToCopyName);

		// Send the updated state to the Gem Tracker component (gem tracker also cares about
		// build change)
		ipcWebContentsSend(
			"subscribeToGemUpdates",
			mainWindow.webContents,
			objectFactory.getGemTracker().getGemDataDto()
		);

		// Send the updated state to the Zone Tracker component
		ipcWebContentsSend(
			"zoneUpdatesFromLog",
			mainWindow.webContents,
			objectFactory.getZoneTracker().getZoneDataDto()
		);

		// Return the updated state to Zone Notes Settings component
		return objectFactory.getZoneTracker().getActNotesSettingsDto();
	});

	ipcMainHandle("postResetActNoteForAct", async (_, actName) => {
		return objectFactory.getZoneTracker().resetActNoteForAct(actName);
	});

	// --- Handle events from the Zone Notes SETTINGS --- //
	ipcMainHandle("getZoneNotesSettingsState", async (_, args) => {
		return objectFactory.getZoneTracker().getZoneNotesSettingsDto();
	});

	ipcMainHandle("postBuildSelectedFromZoneNotes", async (_, buildName) => {
		objectFactory.getSettingsService().saveBuildName(buildName);
		objectFactory.getGemTracker().loadGemSetup(buildName);
		objectFactory.getGemTracker()
			.setGemSetupFromPlayerLevel(objectFactory.getLevelTracker().playerLevel);
		objectFactory.getZoneTracker().loadActNotes();
		objectFactory.getZoneTracker().loadZoneNotes();

		// Send the updated state to the Gem Tracker component (gem tracker also cares about
		// build change)
		ipcWebContentsSend(
			"subscribeToGemUpdates",
			mainWindow.webContents,
			objectFactory.getGemTracker().getGemDataDto()
		);

		// Send the updated state to the Zone Tracker component
		ipcWebContentsSend(
			"zoneUpdatesFromLog",
			mainWindow.webContents,
			objectFactory.getZoneTracker().getZoneDataDto()
		);

		// Return the updated state to Zone Notes Settings component
		return objectFactory.getZoneTracker().getZoneNotesSettingsDto();
	});

	ipcMainHandle("postAddNewBuildFromZoneNotes", async (_, buildName) => {
		// Set the current build
		objectFactory.getSettingsService().saveBuildName(buildName);

		// Save the new build & load it
		objectFactory.getGemTracker().saveNewBuild(buildName);
		objectFactory.getGemTracker().loadGemSetup(buildName);
		objectFactory.getGemTracker()
			.setGemSetupFromPlayerLevel(objectFactory.getLevelTracker().playerLevel);
		objectFactory.getZoneTracker().loadActNotes();
		objectFactory.getZoneTracker().loadZoneNotes();

		// Send the updated state to the Gem Tracker component (gem tracker also cares about
		// build change)
		ipcWebContentsSend(
			"subscribeToGemUpdates",
			mainWindow.webContents,
			objectFactory.getGemTracker().getGemDataDto()
		);

		// Send the updated state to the Zone Tracker component
		ipcWebContentsSend(
			"zoneUpdatesFromLog",
			mainWindow.webContents,
			objectFactory.getZoneTracker().getZoneDataDto()
		);

		// Return the updated state to Zone Notes Settings component
		return objectFactory.getZoneTracker().getZoneNotesSettingsDto();
	});

	ipcMainHandle("postDeleteBuildFromZoneNotes", async (_, buildName) => {
		// Set to default
		objectFactory.getSettingsService().saveBuildName("Default");

		// Delete the build & load Default
		objectFactory.getGemTracker().deleteBuild(buildName);
		objectFactory.getGemTracker().loadGemSetup("Default");
		objectFactory.getGemTracker()
			.setGemSetupFromPlayerLevel(objectFactory.getLevelTracker().playerLevel);
		objectFactory.getZoneTracker().loadActNotes();
		objectFactory.getZoneTracker().loadZoneNotes();

		// Send the updated state to the Gem Tracker component (gem tracker also cares about
		// build change)
		ipcWebContentsSend(
			"subscribeToGemUpdates",
			mainWindow.webContents,
			objectFactory.getGemTracker().getGemDataDto()
		);

		// Send the updated state to the Zone Tracker component
		ipcWebContentsSend(
			"zoneUpdatesFromLog",
			mainWindow.webContents,
			objectFactory.getZoneTracker().getZoneDataDto()
		);

		// Return the updated state to Zone Notes Settings component
		return objectFactory.getZoneTracker().getZoneNotesSettingsDto();
	});

	ipcMainHandle("saveZoneNotesForBuild", async (_, request) => {
		// Set the current build
		objectFactory.getSettingsService().saveBuildName(request.buildName);

		// Save the new build
		objectFactory.getZoneTracker().saveZoneNotes(request.buildName, request.allZoneNotes);

		// Send the updated state to the Gem Tracker component (gem tracker also cares about
		// build change)
		ipcWebContentsSend(
			"subscribeToGemUpdates",
			mainWindow.webContents,
			objectFactory.getGemTracker().getGemDataDto()
		);

		// Send the updated state to the Zone Tracker component
		ipcWebContentsSend(
			"zoneUpdatesFromLog",
			mainWindow.webContents,
			objectFactory.getZoneTracker().getZoneDataDto()
		);

		// Return the updated state to Zone Notes Settings component
		return objectFactory.getZoneTracker().getZoneNotesSettingsDto();
	});

	ipcMainHandle("postCopyZoneNotesFromBuild", async (_, request) => {
		// Set the current build
		objectFactory.getSettingsService().saveBuildName(request.buildName);

		// Copy the zone notes to the current build
		objectFactory.getZoneTracker().CopyZoneNotesFromBuild(request.buildName, request.buildToCopyName);

		// Send the updated state to the Gem Tracker component (gem tracker also cares about
		// build change)
		ipcWebContentsSend(
			"subscribeToGemUpdates",
			mainWindow.webContents,
			objectFactory.getGemTracker().getGemDataDto()
		);

		// Send the updated state to the Zone Tracker component
		ipcWebContentsSend(
			"zoneUpdatesFromLog",
			mainWindow.webContents,
			objectFactory.getZoneTracker().getZoneDataDto()
		);

		// Return the updated state to Zone Notes Settings component
		return objectFactory.getZoneTracker().getZoneNotesSettingsDto();
	});

	ipcMainHandle("postResetZoneNoteForZone", async (_, zoneCode) => {
		return objectFactory.getZoneTracker().resetZoneNoteForZone(zoneCode);
	});

	// Handle UI window position events
	ipcMainHandle("getSettingsOverlayPositionSettings", async (_, args) => {
		return objectFactory.getSettingsService().getSettingsOverlayPositionSettings();
	});

	ipcMainHandle("saveSettingsOverlayPositionSettings", async (event, settingsOverlaySettings) => {
		objectFactory
			.getSettingsService()
			.saveSettingsOverlayPositionSettings(settingsOverlaySettings);
	});

	ipcMainHandle("getZoneOverlayPositionSettings", async (_, args) => {
		return objectFactory.getSettingsService().getZoneOverlayPositionSettings();
	});

	ipcMainHandle("saveZoneOverlayPositionSettings", async (_, zoneSettings) => {
		objectFactory.getSettingsService().saveZoneOverlayPositionSettings(zoneSettings);
	});

	ipcMainHandle("getLayoutImagesOverlayPositionSettings", async (_, args) => {
		return objectFactory.getSettingsService().getLayoutImagesOverlayPositionSettings();
	});

	ipcMainHandle("saveLayoutImagesOverlayPositionSettings", async (event, layoutImageSettings) => {
		objectFactory
			.getSettingsService()
			.saveLayoutImagesOverlayPositionSettings(layoutImageSettings);
	});

	ipcMainHandle("getLevelOverlayPositionSettings", async (_, args) => {
		return objectFactory.getSettingsService().getLevelOverlayPositionSettings();
	});

	ipcMainHandle("saveLevelOverlayPositionSettings", async (_, levelSettings) => {
		objectFactory.getSettingsService().saveLevelOverlayPositionSettings(levelSettings);
	});

	ipcMainHandle("getGemOverlayPositionSettings", async (_, args) => {
		return objectFactory.getSettingsService().getGemOverlayPositionSettings();
	});

	ipcMainHandle("saveGemOverlayPositionSettings", async (_, gemSettings) => {
		objectFactory.getSettingsService().saveGemOverlayPositionSettings(gemSettings);
	});
}

/** Collapses/expands the act notes, saves it and tells the renderer. Returns the new state. */
function toggleActNotesCollapsed(mainWindow: BrowserWindow): boolean {
	const settings = objectFactory.getSettingsService();
	const collapsed = !settings.getActNotesCollapsed();
	settings.saveActNotesCollapsed(collapsed);
	sendHotkeyEvent(mainWindow, "ToggleActNotes", collapsed);
	return collapsed;
}

/** Toggles a single tracker on/off and tells the renderer */
function toggleTracker(
	mainWindow: BrowserWindow,
	stateKey: "zoneNotesOpen" | "layoutImagesOpen" | "levelTrackerOpen" | "gemTrackerOpen",
	hotkey: HotkeyEvent["hotkey"]
) {
	const stateTracker = objectFactory.getStateTracker();
	stateTracker[stateKey] = !stateTracker[stateKey];
	stateTracker.saveOverlayVisibility();
	sendHotkeyEvent(mainWindow, hotkey, stateTracker[stateKey]);
}

/** What each customisable hotkey does */
function getHotkeyHandlers(mainWindow: BrowserWindow): Record<HotkeyAction, () => void> {
	return {
		//Hide/show the WHOLE overlay - default shown
		toggleAllOverlays: () => {
			toggleOverlayHidden(mainWindow);
		},
		//Show/hide settings - default hidden
		toggleSettings: () => {
			const opening = !objectFactory.getStateTracker().settingsOpen;

			// Opening settings while everything is hidden brings the overlay back
			if (opening && objectFactory.getStateTracker().overlayHidden) {
				toggleOverlayHidden(mainWindow);
			}

			// Also enables/disables clicks on the overlay
			setSettingsOpen(mainWindow, opening);
		},
		toggleZoneNotes: () => toggleTracker(mainWindow, "zoneNotesOpen", "ToggleZoneNotes"),
		toggleLayoutImages: () =>
			toggleTracker(mainWindow, "layoutImagesOpen", "ToggleLayoutImages"),
		toggleLevelTracker: () =>
			toggleTracker(mainWindow, "levelTrackerOpen", "ToggleLevelTracker"),
		toggleGemTracker: () => toggleTracker(mainWindow, "gemTrackerOpen", "ToggleGemTracker"),
		toggleActNotes: () => {
			toggleActNotesCollapsed(mainWindow);
		},
	};
}

/** Actions whose hotkey could not be registered last time (in use elsewhere / invalid) */
let failedHotkeys: HotkeyAction[] = [];

/** (Re)registers every hotkey from settings. Returns the actions that failed to register. */
function registerGlobalHotkeys(mainWindow: BrowserWindow): HotkeyAction[] {
	globalShortcut.unregisterAll();

	const hotkeys = objectFactory.getSettingsService().getHotkeys();
	const handlers = getHotkeyHandlers(mainWindow);
	const failed: HotkeyAction[] = [];

	for (const action of Object.keys(handlers) as HotkeyAction[]) {
		const accelerator = hotkeys[action];
		if (!accelerator) continue; // no hotkey for this action

		try {
			if (!globalShortcut.register(accelerator, handlers[action])) {
				failed.push(action);
			}
		} catch (e) {
			// Electron throws for accelerators it can't parse
			log.warn(`Invalid hotkey "${accelerator}" for ${action}`, e);
			failed.push(action);
		}
	}

	if (failed.length > 0) {
		log.warn("These hotkeys could not be registered:", failed);
	}
	failedHotkeys = failed;
	buildTrayMenu(mainWindow);
	return failed;
}

function getHotkeySettings(): HotkeySettingsDto {
	return {
		hotkeys: objectFactory.getSettingsService().getHotkeys(),
		defaults: { ...DEFAULT_HOTKEYS },
		failed: failedHotkeys,
	};
}

//-----------------------testing
function LogOverlayEventCalls(mainWindow: BrowserWindow) {
	// Still getting used to the events so uhhhhh just log when all of them are used.
	OverlayController.events.addListener("attach", (params) => {
		log.info("attach event emitted", params);
	});

	OverlayController.events.addListener("detach", () => {
		log.info("detach event emitted ");
	});

	OverlayController.events.addListener("fullscreen", () => {
		log.info("fullscreen event emitted");
	});

	OverlayController.events.addListener("moveresize", (params) => {
		log.info("moveresize event emitted ", params);
	});

	OverlayController.events.addListener("blur", (params) => {
		log.info("blur event emitted ", params);
	});

	OverlayController.events.addListener("focus", (params) => {
		log.info("focus event emitted ", params);
	});
}
