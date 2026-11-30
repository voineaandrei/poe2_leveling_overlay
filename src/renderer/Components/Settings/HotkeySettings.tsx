import { useEffect, useRef, useState } from 'react';

const HOTKEY_ROWS: { action: HotkeyAction; label: string }[] = [
	{ action: 'toggleAllOverlays', label: 'Hide/show the whole overlay' },
	{ action: 'toggleSettings', label: 'Show/hide settings' },
	{ action: 'toggleZoneNotes', label: 'Show/hide zone notes' },
	{ action: 'toggleLayoutImages', label: 'Show/hide layout images' },
	{ action: 'toggleLevelTracker', label: 'Show/hide level tracker' },
	{ action: 'toggleGemTracker', label: 'Show/hide gem tracker' },
	{ action: 'toggleActNotes', label: 'Collapse/expand act notes' },
];

const MODIFIER_CODES = new Set([
	'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight',
	'ShiftLeft', 'ShiftRight', 'MetaLeft', 'MetaRight',
]);

const SPECIAL_KEYS: Record<string, string> = {
	CapsLock: 'Capslock',
	ScrollLock: 'Scrolllock',
	NumLock: 'Numlock',
	Space: 'Space',
	Tab: 'Tab',
	Enter: 'Enter',
	Backspace: 'Backspace',
	Delete: 'Delete',
	Insert: 'Insert',
	Home: 'Home',
	End: 'End',
	PageUp: 'PageUp',
	PageDown: 'PageDown',
	ArrowUp: 'Up',
	ArrowDown: 'Down',
	ArrowLeft: 'Left',
	ArrowRight: 'Right',
	PrintScreen: 'PrintScreen',
	Backquote: '`',
	Minus: '-',
	Equal: '=',
	BracketLeft: '[',
	BracketRight: ']',
	Backslash: '\\',
	Semicolon: ';',
	Quote: "'",
	Comma: ',',
	Period: '.',
	Slash: '/',
	NumpadAdd: 'numadd',
	NumpadSubtract: 'numsub',
	NumpadMultiply: 'nummult',
	NumpadDivide: 'numdiv',
	NumpadDecimal: 'numdec',
};

/** KeyboardEvent.code -> Electron accelerator key (uses the physical key, so Ctrl+Alt / AltGr
 * combos that type odd characters still map to the right key) */
function codeToAcceleratorKey(code: string): string | null {
	if (/^Key[A-Z]$/.test(code)) return code.slice(3);
	if (/^Digit[0-9]$/.test(code)) return code.slice(5);
	if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
	if (/^Numpad[0-9]$/.test(code)) return `num${code.slice(6)}`;
	return SPECIAL_KEYS[code] ?? null;
}

/** Fallback for synthetic/odd events that don't carry a physical key code */
function codeFromKey(key: string): string {
	if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
	if (/^[0-9]$/.test(key)) return `Digit${key}`;
	if (key === ' ') return 'Space';
	return key; // CapsLock, F5, ArrowUp, Tab... share their name with the code
}

function modifiersOf(e: KeyboardEvent): string[] {
	const mods: string[] = [];
	if (e.ctrlKey) mods.push('Ctrl');
	if (e.altKey) mods.push('Alt');
	if (e.shiftKey) mods.push('Shift');
	if (e.metaKey) mods.push('Super');
	return mods;
}

export function HotkeySettings() {
	const [hotkeys, setHotkeys] = useState<HotkeysDto | null>(null);
	const [defaults, setDefaults] = useState<HotkeysDto | null>(null);
	const [failed, setFailed] = useState<HotkeyAction[]>([]);
	const [recording, setRecording] = useState<HotkeyAction | null>(null);
	const [preview, setPreview] = useState('');
	const [error, setError] = useState('');

	// Latest values for the keydown listener without re-subscribing on every render
	const hotkeysRef = useRef(hotkeys);
	hotkeysRef.current = hotkeys;

	const applyResponse = (response: HotkeySettingsDto) => {
		setHotkeys(response.hotkeys);
		setDefaults(response.defaults);
		setFailed(response.failed);
	};

	useEffect(() => {
		window.electron.getHotkeys().then(applyResponse);
	}, []);

	const saveHotkeys = (newHotkeys: HotkeysDto) => {
		window.electron.saveHotkeys(newHotkeys).then(applyResponse);
	};

	const stopRecording = (resumeHotkeys: boolean) => {
		setRecording(null);
		setPreview('');
		if (resumeHotkeys) window.electron.setHotkeysSuspended(false);
	};

	const startRecording = (action: HotkeyAction) => {
		setError('');
		setPreview('');
		setRecording(action);
		// Otherwise pressing an existing combo would fire it instead of being recorded
		window.electron.setHotkeysSuspended(true);
	};

	// Record the next key combo
	useEffect(() => {
		if (!recording) return;

		const onKeyDown = (e: KeyboardEvent) => {
			e.preventDefault();
			e.stopPropagation();

			const mods = modifiersOf(e);
			if (e.code === 'Escape' && mods.length === 0) {
				stopRecording(true);
				return;
			}
			if (MODIFIER_CODES.has(e.code)) {
				setPreview(mods.length ? `${mods.join('+')}+…` : '');
				return;
			}

			const key = codeToAcceleratorKey(e.code || codeFromKey(e.key));
			if (!key) {
				setError(`"${e.code || e.key}" can't be used as a hotkey.`);
				return;
			}
			// A bare letter would fire every time you type in game chat
			const isFunctionKey = /^F\d+$/.test(key);
			if (!isFunctionKey && !mods.some((m) => m !== 'Shift')) {
				setError('Use Ctrl, Alt or Win together with the key (F1-F24 can be used alone).');
				return;
			}

			const accelerator = [...mods, key].join('+');
			const current = hotkeysRef.current;
			if (!current) return;

			const clash = HOTKEY_ROWS.find(
				(row) => row.action !== recording && current[row.action].toLowerCase() === accelerator.toLowerCase()
			);
			if (clash) {
				setError(`${accelerator} is already used for "${clash.label}".`);
				return;
			}

			setError('');
			stopRecording(false); // saving re-registers every hotkey anyway
			saveHotkeys({ ...current, [recording]: accelerator });
		};

		const onKeyUp = (e: KeyboardEvent) => {
			if (MODIFIER_CODES.has(e.code)) {
				const mods = modifiersOf(e);
				setPreview(mods.length ? `${mods.join('+')}+…` : '');
			}
		};

		window.addEventListener('keydown', onKeyDown, true);
		window.addEventListener('keyup', onKeyUp, true);
		return () => {
			window.removeEventListener('keydown', onKeyDown, true);
			window.removeEventListener('keyup', onKeyUp, true);
		};
	}, [recording]);

	// Never leave the global hotkeys switched off (e.g. settings page changed mid-recording)
	const recordingRef = useRef(recording);
	recordingRef.current = recording;
	useEffect(() => () => {
		if (recordingRef.current) window.electron.setHotkeysSuspended(false);
	}, []);

	if (!hotkeys || !defaults) return null;

	const isDefault = HOTKEY_ROWS.every(({ action }) => hotkeys[action] === defaults[action]);

	return (
		<div className="HotkeySettings">
			{HOTKEY_ROWS.map(({ action, label }) => {
				const isRecording = recording === action;
				const hasFailed = failed.includes(action);
				return (
					<div className="HotkeyRow" key={action}>
						<span className="HotkeyLabel">{label}</span>
						<button
							className={`HotkeyButton${isRecording ? ' HotkeyButton--recording' : ''}${hasFailed ? ' HotkeyButton--failed' : ''}`}
							onClick={() => (isRecording ? stopRecording(true) : startRecording(action))}
							title={isRecording ? 'Press the new key combo (Esc to cancel)' : 'Click, then press the new key combo'}
						>
							{isRecording ? preview || 'Press keys… (Esc cancels)' : hotkeys[action] || 'None'}
						</button>
						{hotkeys[action] && !isRecording && (
							<button
								className="HotkeyClearButton"
								onClick={() => saveHotkeys({ ...hotkeys, [action]: '' })}
								title="Remove this hotkey"
							>
								&times;
							</button>
						)}
						{hasFailed && (
							<span className="HotkeyFailed">Not active - already used by another app?</span>
						)}
					</div>
				);
			})}
			{error && <p className="HotkeyError">{error}</p>}
			<div className="HotkeyFooter">
				<button
					className="HotkeyResetButton"
					disabled={isDefault}
					onClick={() => {
						setError('');
						saveHotkeys({ ...defaults });
					}}
				>
					Reset to defaults
				</button>
				<span className="HotkeyHint">
					The overlay can also be hidden with the Hide/Show button, and settings opened from the tray icon.
				</span>
			</div>
		</div>
	);
}
