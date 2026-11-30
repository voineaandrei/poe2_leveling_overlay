import { useEffect, useState, useLayoutEffect } from 'react';
import { HotkeySettings } from './HotkeySettings';

const OPACITY_SLIDERS: { key: keyof OverlayOpacityDto; label: string }[] = [
    { key: 'zoneNotes', label: 'Zone notes' },
    { key: 'layoutImages', label: 'Layout images' },
    { key: 'levelTracker', label: 'Level tracker' },
    { key: 'gemTracker', label: 'Gem tracker' },
];

const FONT_SIZE_SLIDERS: { key: keyof OverlayFontSizesDto; label: string }[] = [
    { key: 'zoneNotes', label: 'Zone notes' },
    { key: 'levelTracker', label: 'Level tracker' },
    { key: 'gemTracker', label: 'Gem tracker' },
];

export function GeneralSettingsComponent({
    fontSize,
    setFontSizeFunction,
    overlayOpacity,
    setOverlayOpacityFunction,
    overlayFontSizes,
    setOverlayFontSizesFunction,
    onDirtyChange,
}: {
    fontSize: number;
    setFontSizeFunction: (n: number) => void;
    overlayOpacity: OverlayOpacityDto;
    setOverlayOpacityFunction: (o: OverlayOpacityDto) => void;
    overlayFontSizes: OverlayFontSizesDto;
    setOverlayFontSizesFunction: (s: OverlayFontSizesDto) => void;
    onDirtyChange?: (isDirty: boolean) => void;
}) {
    // Setting up the Client Path inputs
    const [clientPath, setClientPath] = useState('');
    const [savedClientPath, setSavedClientPath] = useState('');
    const [isClientPathSaveClicked, setIsClientPathSaveClicked] = useState(false);
    const [isClientWatcherActive, setIsClientWatcherActive] = useState(Boolean);

    // This basically just records keystrokes in the input component so that the text
    // is actually stored.
    const handleClientPathChange = (event: any) => {
        setClientPath(event.target.value);
        setIsClientPathSaveClicked(false);
    };

    // Setting up the Font Size inputs
    const [fontSizeInput, setFontSizeInput] = useState(String(fontSize));

    useEffect(() => {
        setFontSizeInput(String(fontSize));
    }, [fontSize]);

    const handleSaveFontSize = () => {
        const parsed = parseInt(fontSizeInput, 10);
        if (!isNaN(parsed)) {
            window.electron.saveFontSize(parsed);
            setFontSizeFunction(parsed);
        }
    };

    // Get initial state - this is required for the input to show the current client path.
    useEffect(() => {
        window.electron.getClientPath().then((clientPath) => {
            setClientPath(clientPath);
            setSavedClientPath(clientPath);
        });
    }, []);

    // Post the clientPath provided by the user and get a bool saying whether or not the
    // log watcher was activated.
    const handleSaveClientPathClicked = (event: any) => {
        window.electron.saveClientPath(clientPath).then((isWatcherActive) => {
            setIsClientWatcherActive(isWatcherActive);
            setIsClientPathSaveClicked(true);
            setSavedClientPath(clientPath);
        });
    };

    // Unsaved = typed a font size or Client.txt path but didn't press Save
    const isDirty = fontSizeInput !== String(fontSize) || clientPath !== savedClientPath;

    useLayoutEffect(() => {
        onDirtyChange?.(isDirty);
    }, [isDirty, onDirtyChange]);

    useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

    // Opacity sliders apply (and save) immediately so you can see the result live
    const handleOpacityChange = (key: keyof OverlayOpacityDto, percent: number) => {
        setOverlayOpacityFunction({ ...overlayOpacity, [key]: percent / 100 });
    };

    // Get initial state for whether or not the client log reader was attached.
    useEffect(() => {
        window.electron.getIsClientWatcherActive()
            .then((isClientWatcherActive: boolean) => {
                setIsClientWatcherActive(isClientWatcherActive);
            });
    }, []);

    const getClientPathSaveButtonText = () => {
        if (isClientPathSaveClicked) {
            return 'Saved!';
        }
        return 'Save';
    };

    const conditionalDisplayClientWatcherWarning = () => {
        if (isClientWatcherActive) {
            return;
        }

        return (
            <p className="ClientWatcherNotActiveWarning">
                Cannot access Path Of Exile 2 logs! Please update your path!
            </p>
        );
    };

    return (
        <div className="GeneralSettingsComponent">
            <h3>General Settings</h3>
            <div className="FontSizeUpdaterWrapper">
                <label className="SettingsLabel">Font Size:</label>
                <input
                    autoComplete={fontSize.toString()}
                    className="FontSizeInput"
                    name="fontSize"
                    value={fontSizeInput}
                    onChange={(e) => setFontSizeInput(e.target.value)}
                    type="number"
                />
                <button onClick={handleSaveFontSize} style={{ marginLeft: 8 }}>
                    Save
                </button>
            </div>
            <div className="OpacitySettingsWrapper">
                <h3>Font Size per Box</h3>
                <p className="OpacitySettingsHint">Applied live. "Default" uses the Font Size above.</p>
                {FONT_SIZE_SLIDERS.map(({ key, label }) => {
                    const size = overlayFontSizes[key] ?? 0;
                    return (
                        <div className="OpacitySliderRow" key={key}>
                            <label className="OpacitySliderLabel" htmlFor={`font-size-${key}`}>
                                {label}
                            </label>
                            <input
                                id={`font-size-${key}`}
                                className="OpacitySlider"
                                type="range"
                                min={6}
                                max={40}
                                step={1}
                                value={size > 0 ? size : fontSize}
                                onChange={(e) =>
                                    setOverlayFontSizesFunction({ ...overlayFontSizes, [key]: Number(e.target.value) })
                                }
                            />
                            <span className="OpacitySliderValue">{size > 0 ? `${size}px` : 'Default'}</span>
                            {size > 0 && (
                                <button
                                    className="FontSizeResetButton"
                                    onClick={() => setOverlayFontSizesFunction({ ...overlayFontSizes, [key]: 0 })}
                                    title="Use the main Font Size again"
                                >
                                    Reset
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>
            <div className="OpacitySettingsWrapper">
                <h3>Background Opacity</h3>
                <p className="OpacitySettingsHint">Only the grey background fades; text stays fully visible. 0% = fully transparent.</p>
                {OPACITY_SLIDERS.map(({ key, label }) => {
                    const percent = Math.round((overlayOpacity[key] ?? 0.7) * 100);
                    return (
                        <div className="OpacitySliderRow" key={key}>
                            <label className="OpacitySliderLabel" htmlFor={`opacity-${key}`}>
                                {label}
                            </label>
                            <input
                                id={`opacity-${key}`}
                                className="OpacitySlider"
                                type="range"
                                min={0}
                                max={100}
                                step={5}
                                value={percent}
                                onChange={(e) => handleOpacityChange(key, Number(e.target.value))}
                            />
                            <span className="OpacitySliderValue">{percent}%</span>
                        </div>
                    );
                })}
            </div>
            <div className="HotkeysWrapper">
                <h3>Hotkeys</h3>
                <HotkeySettings />
            </div>
            <div className="ClientPathUpdaterWrapper">
                <h3>Enter your Client.txt Path here</h3>
                <div>
                    <p>Required for automatic updating. Path should look like this:</p>
                    <p>{'<path-to-steam>'}/steamapps/common/Path of Exile 2/logs/Client.txt</p>
                    {conditionalDisplayClientWatcherWarning()}
                    <label className="SettingsLabel">
                        Path:
                        <input
                            autoComplete={clientPath}
                            className="ClientPathInput"
                            name="clientPath"
                            value={clientPath}
                            onChange={handleClientPathChange}
                        />
                        <button
                            className="SaveClientPathSettingsButton"
                            title="saveClientPath"
                            onClick={handleSaveClientPathClicked}
                        >
                            {getClientPathSaveButtonText()}
                        </button>
                    </label>
                </div>
            </div>
        </div>
    );
}