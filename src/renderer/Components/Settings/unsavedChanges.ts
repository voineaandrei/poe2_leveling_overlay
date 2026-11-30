/** Shared helpers for tracking unsaved edits on the settings pages. */

export const UNSAVED_CHANGES_MESSAGE =
	"You have unsaved changes on this page. Discard them?";

/** Returns true if it's OK to throw away the current edits (nothing changed, or user agreed). */
export function confirmDiscardChanges(isDirty: boolean): boolean {
	return !isDirty || window.confirm(UNSAVED_CHANGES_MESSAGE);
}

/** Cheap deep-compare for the plain JSON objects the settings pages edit. */
export function isSameJson(a: unknown, b: unknown): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

/** Drop empty lines at the end of a gem setup (a trailing Enter in the textarea used to be saved
 * as an empty gem link, which showed up as an extra blank line in the Gem Tracker). */
export function trimTrailingEmptyLines(lines: string[]): string[] {
	const result = [...lines];
	while (result.length > 0 && result[result.length - 1].trim() === "") {
		result.pop();
	}
	return result;
}
