/**
 * Resolves a CSS color expression, such as `var(--text-accent)`, to a computed
 * color as seen from inside `context`. Returns null if it isn't a color.
 */
export function resolveCssColor(
	expression: string,
	context: HTMLElement,
): string | null {
	const wrapperEl = context.createSpan("css-editor-color-probe");
	const probeEl = wrapperEl.createSpan();
	try {
		// Obsidian's callout variables are bare RGB values like "68, 207, 110"
		for (const candidate of [expression, `rgb(${expression})`]) {
			probeEl.setCssProps({ color: candidate });
			// An invalid value inherits the parent's color instead
			wrapperEl.setCssProps({ color: "rgb(1, 2, 3)" });
			const first = probeEl.win.getComputedStyle(probeEl).color;
			wrapperEl.setCssProps({ color: "rgb(4, 5, 6)" });
			const second = probeEl.win.getComputedStyle(probeEl).color;
			if (first === second) return first;
		}
		return null;
	} finally {
		wrapperEl.remove();
	}
}
