import { useEffect, useRef, useState } from "react";
import "./App.css";
import { GemTrackerComponent } from "./Components/GemTrackerComponent";
import { LevelTrackerComponent } from "./Components/LevelTrackerComponent";
import { OverlayToggleButton } from "./Components/OverlayToggleButton";
import { SettingsComponent } from "./Components/Settings/SettingsComponent";
import { ZoneTrackerComponent } from "./Components/ZoneTracker/ZoneTrackerComponent";
import { DEFAULT_BACKGROUND_OPACITY } from "./Components/overlayBackground";

const DEFAULT_OPACITY: OverlayOpacityDto = {
	zoneNotes: DEFAULT_BACKGROUND_OPACITY,
	layoutImages: DEFAULT_BACKGROUND_OPACITY,
	levelTracker: DEFAULT_BACKGROUND_OPACITY,
	gemTracker: DEFAULT_BACKGROUND_OPACITY,
};

function App() {
	const [settingsActive, setSettingsActive] = useState(false);
	const [zoneNotesActive, setZoneNotesActive] = useState(true);
	const [layoutImagesActive, setLayoutImagesActive] = useState(true);
	const [levelTrackerActive, setLevelTrackerActive] = useState(false); // hidden by default
	const [gemTrackerActive, setGemTrackerActive] = useState(true);

	// Master switch for every overlay element (hotkey / toggle button / tray)
	const [overlayHidden, setOverlayHidden] = useState(false);
	const [overlayOpacity, setOverlayOpacity] = useState<OverlayOpacityDto>(DEFAULT_OPACITY);

	const [fontSize, setFontSize] = useState(11);

	// Act notes can be collapsed to leave room for the zone notes (hotkey or the ▾ button).
	// The state is kept and saved by main, so the hotkey and the button always agree.
	const [actNotesCollapsed, setActNotesCollapsed] = useState(false);
	const toggleActNotesCollapsed = () => {
		window.electron.postToggleActNotesCollapsed().then(setActNotesCollapsed);
	};

	useEffect(() => {
		window.electron.subscribeToHotkeys((hotkeyEvent) => {
			console.log("Received hotkey event in renderer: ", hotkeyEvent);
			switch (hotkeyEvent.hotkey) {
				case "ToggleSettings":
					setSettingsActive(hotkeyEvent.value);
					break;
				case "ToggleZoneNotes":
					setZoneNotesActive(hotkeyEvent.value);
					break;
				case "ToggleLayoutImages":
					setLayoutImagesActive(hotkeyEvent.value);
					break;
				case "ToggleLevelTracker":
					setLevelTrackerActive(hotkeyEvent.value);
					break;
				case "ToggleGemTracker":
					setGemTrackerActive(hotkeyEvent.value);
					break;
				case "ToggleAllOverlays":
					setOverlayHidden(hotkeyEvent.value);
					break;
				case "ToggleActNotes":
					setActNotesCollapsed(hotkeyEvent.value);
					break;
				default:
					console.log("Unrecognised hotkey!", hotkeyEvent.hotkey);
			}
		});
	}, []);

	useEffect(() => {
		window.electron.getFontSize().then((fontSize) => {
			setFontSize(fontSize);
		});
		window.electron.getOverlayOpacity().then((opacity) => {
			setOverlayOpacity({ ...DEFAULT_OPACITY, ...opacity });
		});
		window.electron.getIsOverlayHidden().then(setOverlayHidden);
		window.electron.getOverlayVisibility().then((visibility) => {
			setZoneNotesActive(visibility.zoneNotes);
			setLayoutImagesActive(visibility.layoutImages);
			setLevelTrackerActive(visibility.levelTracker);
			setGemTrackerActive(visibility.gemTracker);
		});
		window.electron.getActNotesCollapsed().then(setActNotesCollapsed);
		window.electron.getOverlayFontSizes().then(setOverlayFontSizes);
	}, []);

	// Sliders update live; saving waits until the slider stops moving, instead of rewriting the
	// settings file on every pixel of the drag
	// Font size per box (0 = the main font size), saved the same way as the opacity
	const [overlayFontSizes, setOverlayFontSizes] = useState<OverlayFontSizesDto>({
		zoneNotes: 0,
		levelTracker: 0,
		gemTracker: 0,
	});
	const saveFontSizesTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const updateOverlayFontSizes = (sizes: OverlayFontSizesDto) => {
		setOverlayFontSizes(sizes);
		clearTimeout(saveFontSizesTimer.current);
		saveFontSizesTimer.current = setTimeout(() => window.electron.saveOverlayFontSizes(sizes), 300);
	};
	const boxFontSize = (size: number) => (size > 0 ? size : fontSize);

	const saveOpacityTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const updateOverlayOpacity = (opacity: OverlayOpacityDto) => {
		setOverlayOpacity(opacity);
		clearTimeout(saveOpacityTimer.current);
		saveOpacityTimer.current = setTimeout(() => window.electron.saveOverlayOpacity(opacity), 300);
	};

	return (
		<div
			style={{ fontSize: fontSize }}
			className={settingsActive ? "overlay-container-shown" : "overlay-container-hidden"}
		>
			{/* Settings stay mounted (just hidden) so closing them doesn't wipe unsaved edits */}
			<SettingsComponent
				hidden={!settingsActive}
				fontSize={fontSize}
				setFontSizeFunction={setFontSize}
				overlayOpacity={overlayOpacity}
				setOverlayOpacityFunction={updateOverlayOpacity}
				overlayFontSizes={overlayFontSizes}
				setOverlayFontSizesFunction={updateOverlayFontSizes}
			/>
			{!overlayHidden && (
				/* Zone tracker component set up a little different becuase zone & layout are coupled */
				<ZoneTrackerComponent
					zoneNotesActive={zoneNotesActive}
					layoutImagesActive={layoutImagesActive}
					zoneNotesOpacity={overlayOpacity.zoneNotes}
					zoneNotesFontSize={boxFontSize(overlayFontSizes.zoneNotes)}
					layoutImagesOpacity={overlayOpacity.layoutImages}
					actNotesCollapsed={actNotesCollapsed}
					toggleActNotesCollapsed={toggleActNotesCollapsed}
				/>
			)}
			{!overlayHidden && levelTrackerActive && (
				<LevelTrackerComponent
					opacity={overlayOpacity.levelTracker}
					fontSize={boxFontSize(overlayFontSizes.levelTracker)}
				/>
			)}
			{!overlayHidden && gemTrackerActive && (
				<GemTrackerComponent
					opacity={overlayOpacity.gemTracker}
					fontSize={boxFontSize(overlayFontSizes.gemTracker)}
				/>
			)}
			<OverlayToggleButton
				overlayHidden={overlayHidden}
				settingsActive={settingsActive}
				setOverlayHidden={setOverlayHidden}
			/>
		</div>
	);
}

export default App;
