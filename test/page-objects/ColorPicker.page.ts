import type { ChainablePromiseElement } from "webdriverio";
import { Key } from "webdriverio";
import CssEditorView from "./CssEditorView.page";
import { clickWhenStable, waitForStable } from "./helpers";

type Point = [x: number, y: number];

class ColorPicker {
	swatchEl(line: number) {
		return CssEditorView.lineEl(line).$(".css-editor-color-swatch");
	}
	swatchEls(line: number) {
		return CssEditorView.lineEl(line).$$(".css-editor-color-swatch");
	}
	/** The popover, or the modal on phones. */
	get popoverEl() {
		return browser.$(".css-editor-color-popover, .css-editor-color-modal");
	}
	get modalBackdropEl() {
		return browser.$(
			".modal-container:has(.css-editor-color-modal) > .modal-bg",
		);
	}
	get saturationEl() {
		return this.popoverEl.$(".css-editor-color-picker-sv");
	}
	get hueEl() {
		return this.popoverEl.$(".css-editor-color-picker-hue");
	}
	get alphaEl() {
		return this.popoverEl.$(".css-editor-color-picker-alpha");
	}
	get formatSelectEl() {
		return this.popoverEl.$(".css-editor-color-picker-controls select");
	}
	get eyedropperButtonEl() {
		return this.popoverEl.$(
			'.css-editor-color-picker-controls [aria-label="Pick color from screen"]',
		);
	}
	fieldInputEl(index: number) {
		return this.popoverEl.$(
			`.css-editor-color-picker-field:nth-child(${index + 1}) > input`,
		);
	}

	async open(line: number) {
		await clickWhenStable(this.swatchEl(line));
		await waitForStable(this.popoverEl);
	}

	async closeWithEscape() {
		await browser.keys(Key.Escape);
		await this.popoverEl.waitForExist({ reverse: true });
	}

	async selectFormat(format: "hex" | "rgb" | "hsl") {
		await this.formatSelectEl.selectByAttribute("value", format);
	}

	// Not setValue: clearing blurs the field, which restores its value
	async setField(index: number, value: string) {
		const inputEl = this.fieldInputEl(index);
		await inputEl.click();
		await browser.execute(
			(input) => (input as unknown as HTMLInputElement).select(),
			await inputEl.getElement(),
		);
		await browser.keys(value);
	}

	async getSwatchColor(line: number): Promise<string> {
		return browser.execute(
			(swatch) => swatch.style.getPropertyValue("--swatch-color"),
			await this.swatchEl(line).getElement(),
		);
	}

	/** What the browser resolves a CSS color expression to. */
	async computeColor(expression: string): Promise<string> {
		return browser.execute((expression) => {
			const probeEl = document.body.createSpan();
			probeEl.setCssProps({ color: expression });
			const color = getComputedStyle(probeEl).color;
			probeEl.detach();
			return color;
		}, expression);
	}

	async getFieldLabels(): Promise<string[]> {
		return browser.execute(() =>
			Array.from(
				document.querySelectorAll(
					":is(.css-editor-color-popover, .css-editor-color-modal) .css-editor-color-picker-field > span",
				),
			).map((el) => el.textContent ?? ""),
		);
	}

	async expectFieldValues(expected: string[]) {
		await browser.waitUntil(
			async () => {
				const values = await browser.execute(() =>
					Array.from(
						document.querySelectorAll<HTMLInputElement>(
							":is(.css-editor-color-popover, .css-editor-color-modal) .css-editor-color-picker-field > input",
						),
					).map((input) => input.value),
				);
				return JSON.stringify(values) === JSON.stringify(expected);
			},
			{ timeoutMsg: `fields never became ${JSON.stringify(expected)}` },
		);
	}

	async clickAt(el: ChainablePromiseElement, point: Point) {
		await this.drag(el, [point]);
	}

	async drag(el: ChainablePromiseElement, [start, ...rest]: Point[]) {
		// The pointer targets coordinates measured here, so a modal still
		// sliding in on phones would shift the target out from under them
		await waitForStable(el);
		const { x, y } = await el.getLocation();
		const { width, height } = await el.getSize();
		const toViewport = ([fx, fy]: Point) => ({
			x: Math.round(x + fx * width),
			y: Math.round(y + fy * height),
		});
		let action = browser.action("pointer").move(toViewport(start!)).down();
		for (const point of rest) {
			action = action.move({ ...toViewport(point), duration: 50 });
		}
		await action.up().perform();
	}
}

export default new ColorPicker();
