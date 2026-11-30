import { TextareaHTMLAttributes, useCallback, useEffect, useLayoutEffect, useRef } from "react";

/**
 * Textarea that always grows to fit its content, including lines that wrap because the
 * settings window is narrow. The old textareas sized themselves by counting "\n", so wrapped
 * lines were hidden behind an inner scrollbar and the boxes jumped around while typing.
 */
export function AutoResizeTextarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
	const ref = useRef<HTMLTextAreaElement | null>(null);

	const resize = useCallback(() => {
		const el = ref.current;
		if (!el || el.offsetParent === null) return; // not visible (e.g. settings hidden)

		// Shrinking to 'auto' for a moment can make the scrolling page jump - remember and restore
		const scroller = el.closest(".SettingsPageContent") as HTMLElement | null;
		const prevScrollTop = scroller?.scrollTop ?? 0;

		const borders = el.offsetHeight - el.clientHeight;
		el.style.height = "auto";
		el.style.height = `${el.scrollHeight + borders}px`;

		if (scroller) scroller.scrollTop = prevScrollTop;
	}, []);

	// Resize whenever the text changes
	useLayoutEffect(() => {
		resize();
	}, [props.value, resize]);

	// ...and whenever the width changes (wrapping changes when the settings window is resized)
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		let lastWidth = el.clientWidth;
		const observer = new ResizeObserver(() => {
			if (el.clientWidth !== lastWidth) {
				lastWidth = el.clientWidth;
				resize();
			}
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, [resize]);

	return (
		<textarea
			{...props}
			ref={ref}
			rows={1}
			style={{ overflow: "hidden", resize: "none", ...props.style }}
		/>
	);
}
