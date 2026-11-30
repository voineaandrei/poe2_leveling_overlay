import type { CSSProperties } from 'react';

/** Background alpha used before the user touches the sliders (the app's original look). */
export const DEFAULT_BACKGROUND_OPACITY = 0.7;

/**
 * Style for a tracker's content div: the "Background opacity" slider only changes the grey
 * background (via the --bg-alpha CSS variable used in index.css), never the text.
 * When the background gets see-through, a dark outline keeps the text readable over the game.
 */
export function overlayBackgroundStyle(backgroundOpacity: number = DEFAULT_BACKGROUND_OPACITY): CSSProperties {
	const alpha = Math.min(1, Math.max(0, backgroundOpacity));
	return {
		'--bg-alpha': alpha,
		'--text-outline': alpha < 0.5 ? '0 0 2px #000, 0 0 3px #000, 1px 1px 1px #000' : 'none',
		// Same outline for gradient-coloured (hybrid gem) text, which can't use text-shadow
		'--text-outline-filter': alpha < 0.5 ? 'drop-shadow(0 0 1px #000) drop-shadow(0 0 1px #000)' : 'none',
	} as CSSProperties;
}
