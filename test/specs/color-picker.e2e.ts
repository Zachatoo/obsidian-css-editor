import { obsidianPage } from "wdio-obsidian-service";
import { Key } from "webdriverio";
import ColorPicker from "../page-objects/ColorPicker.page";
import CssEditorView from "../page-objects/CssEditorView.page";
import QuickSwitcherModal from "../page-objects/QuickSwitcherModal.page";

async function openSnippet(...lines: string[]) {
	await CssEditorView.openSnippetWithContent(
		`color-picker-${Date.now()}.css`,
		lines.join("\n"),
	);
}

describe("color picker", function () {
	beforeEach(async () => {
		await browser.keys(Key.Escape); // Close any open modals/menus
		await obsidianPage.loadWorkspaceLayout("empty");
	});

	it("shows a swatch after each color", async () => {
		await openSnippet(
			".a { color: rgba(255, 0, 0, 0.5); }",
			".b { background: #00ff00; }",
			".c { border-color: red; }",
			".d { width: 10px; }",
		);
		await expect(ColorPicker.swatchEl(1)).toExist();
		await expect(ColorPicker.swatchEl(2)).toExist();
		await expect(ColorPicker.swatchEl(3)).toExist();
		await expect(ColorPicker.swatchEl(4)).not.toExist();
	});

	it("closes with escape, a click outside, or a click on a swatch", async () => {
		const platform = await obsidianPage.getPlatform();
		await openSnippet(".a { color: red; }");

		await ColorPicker.open(1);
		await ColorPicker.closeWithEscape();

		await ColorPicker.open(1);
		if (platform.isPhone) {
			await ColorPicker.clickAt(ColorPicker.modalBackdropEl, [0.5, 0.05]);
		} else {
			await CssEditorView.titleEl.click();
		}
		await expect(ColorPicker.popoverEl).not.toExist();

		// On phones the modal covers the swatch
		if (platform.isPhone) return;
		await ColorPicker.open(1);
		await ColorPicker.swatchEl(1).click();
		await expect(ColorPicker.popoverEl).not.toExist();
	});

	it("edits rgb channels in place", async () => {
		await openSnippet(".a { color: rgba(255, 0, 0, 0.5); }");
		await ColorPicker.open(1);
		await expect(ColorPicker.formatSelectEl).toHaveValue("rgb");
		expect(await ColorPicker.getFieldLabels()).toEqual([
			"R",
			"G",
			"B",
			"A",
		]);
		await ColorPicker.expectFieldValues(["255", "0", "0", "0.5"]);

		await ColorPicker.setField(1, "128");
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: rgba(255, 128, 0, 0.5); }",
		);

		await ColorPicker.setField(0, "999");
		await browser.keys(Key.Enter);
		await ColorPicker.expectFieldValues(["255", "128", "0", "0.5"]);
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: rgba(255, 128, 0, 0.5); }",
		);
	});

	it("keeps the hsl hue while saturation is 0", async () => {
		await openSnippet(".a { color: hsl(30, 100%, 50%); }");
		await ColorPicker.open(1);
		await expect(ColorPicker.formatSelectEl).toHaveValue("hsl");
		expect(await ColorPicker.getFieldLabels()).toEqual([
			"H",
			"S",
			"L",
			"A",
		]);
		await ColorPicker.expectFieldValues(["30", "100", "50", "1"]);

		await ColorPicker.setField(1, "0");
		await ColorPicker.setField(0, "200");
		await ColorPicker.setField(1, "50");
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: hsl(200, 50%, 50%); }",
		);
	});

	it("switches between rgb, hsl and hex", async () => {
		await openSnippet(".a { color: rgba(255, 0, 0, 0.5); }");
		await ColorPicker.open(1);

		await ColorPicker.selectFormat("hsl");
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: hsla(0, 100%, 50%, 0.5); }",
		);
		await ColorPicker.expectFieldValues(["0", "100", "50", "0.5"]);

		await ColorPicker.selectFormat("hex");
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: #ff000080; }",
		);
		expect(await ColorPicker.getFieldLabels()).toEqual(["HEX"]);
		await ColorPicker.expectFieldValues(["#ff000080"]);

		await ColorPicker.selectFormat("rgb");
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: rgba(255, 0, 0, 0.5); }",
		);
	});

	it("applies the hex field on enter", async () => {
		await openSnippet(".a { color: #ff0000; }");
		await ColorPicker.open(1);

		await ColorPicker.setField(0, "00ff0080");
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: #ff0000; }",
		);
		await browser.keys(Key.Enter);
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: #00ff0080; }",
		);

		await ColorPicker.setField(0, "rgb(1, 2, 3)");
		await browser.keys(Key.Enter);
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: rgb(1, 2, 3); }",
		);
		await expect(ColorPicker.formatSelectEl).toHaveValue("rgb");

		await ColorPicker.selectFormat("hex");
		await ColorPicker.setField(0, "nope");
		await browser.keys(Key.Enter);
		await ColorPicker.expectFieldValues(["#010203"]);
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: #010203; }",
		);
	});

	it("shows the eyedropper only on desktop", async () => {
		await openSnippet(".a { color: red; }");
		await ColorPicker.open(1);
		const platform = await obsidianPage.getPlatform();
		if (platform.isMobile) {
			await expect(ColorPicker.eyedropperButtonEl).not.toExist();
		} else {
			await expect(ColorPicker.eyedropperButtonEl).toBeDisplayed();
		}
	});

	it("sets opacity with the keyboard", async () => {
		await openSnippet(".a { color: #00ff00; }");
		await ColorPicker.open(1);
		await expect(ColorPicker.saturationEl).toBeFocused();

		await browser.keys(Key.Tab);
		await browser.keys(Key.Tab);
		await expect(ColorPicker.alphaEl).toBeFocused();
		await browser.keys([Key.Shift, Key.ArrowLeft]);
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: #00ff00e6; }",
		);
		await expect(ColorPicker.alphaEl).toHaveAttribute(
			"aria-valuenow",
			"90",
		);
	});

	it("sets opacity with the opacity bar", async () => {
		await openSnippet(".a { color: rgb(0, 255, 0); }");
		await ColorPicker.open(1);

		await ColorPicker.clickAt(ColorPicker.alphaEl, [0.25, 0.5]);
		await browser.waitUntil(
			async () => {
				const text = await CssEditorView.lineEl(1).getText();
				const alpha = /rgba\(0, 255, 0, ([\d.]+)\)/.exec(text)?.[1];
				return (
					alpha !== undefined &&
					Math.abs(Number(alpha) - 0.25) <= 0.02
				);
			},
			{ timeoutMsg: "opacity was never set to about 0.25" },
		);
	});

	it("keeps the hue when dragging to black and back", async () => {
		await openSnippet(".a { color: hsl(200, 100%, 50%); }");
		await ColorPicker.open(1);

		await ColorPicker.drag(ColorPicker.saturationEl, [
			[0.5, 0.5],
			[0.25, 0.75],
			[0, 1],
		]);
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: hsl(200, 0%, 0%); }",
		);
		await expect(ColorPicker.hueEl).toHaveAttribute("aria-valuenow", "200");

		await ColorPicker.drag(ColorPicker.saturationEl, [
			[0.1, 0.9],
			[0.5, 0.5],
			[1, 0],
		]);
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: hsl(200, 100%, 50%); }",
		);
	});

	it("puts the cursor after the color on escape", async function () {
		const platform = await obsidianPage.getPlatform();
		if (platform.isPhone) this.skip();
		await openSnippet(".a { color: #ff0000; }");
		await ColorPicker.open(1);
		await browser.keys(Key.Tab);
		await browser.keys(Key.Tab);
		await browser.keys(Key.ArrowLeft);
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: #ff0000fc; }",
		);

		await ColorPicker.closeWithEscape();
		await CssEditorView.waitForFocus();
		expect(await CssEditorView.getCursorColumn()).toBe(
			".a { color: #ff0000fc".length,
		);

		await browser.keys([platform.isMacOS ? Key.Command : Key.Ctrl, "z"]);
		await expect(CssEditorView.lineEl(1)).toHaveText(
			".a { color: #ff0000; }",
		);
	});

	it("stays above the on-screen keyboard on phones", async function () {
		const platform = await obsidianPage.getPlatform();
		if (!platform.isPhone) this.skip();
		await openSnippet(".a { color: red; }");

		// Obsidian sets this while the keyboard is open
		await browser.execute(() =>
			document.documentElement.setCssProps({
				"--keyboard-height": "400px",
			}),
		);
		try {
			await ColorPicker.open(1);
			const { modalBottom, keyboardTop } = await browser.execute(() => ({
				modalBottom: document
					.querySelector(".css-editor-color-modal")!
					.getBoundingClientRect().bottom,
				keyboardTop: window.innerHeight - 400,
			}));
			expect(modalBottom).toBeLessThanOrEqual(keyboardTop);
		} finally {
			await browser.execute(() =>
				document.documentElement.setCssProps({
					"--keyboard-height": "",
				}),
			);
		}
	});

	it("doesn't focus the editor when the modal closes on phones", async function () {
		const platform = await obsidianPage.getPlatform();
		if (!platform.isPhone) this.skip();
		await openSnippet(".a { color: #ff0000; }");
		await ColorPicker.open(1);
		await ColorPicker.closeWithEscape();
		const editorFocused = await browser.execute(
			() => !!document.activeElement?.closest(".cm-editor"),
		);
		expect(editorFocused).toBe(false);
	});

	it("works in a popout window", async function () {
		const platform = await obsidianPage.getPlatform();
		if (platform.isMobile) this.skip();

		const fileName = `color-picker-${Date.now()}.css`;
		const mainWindow = await browser.getWindowHandle();
		await browser.executeObsidian(async ({ app }, fileName) => {
			await app.vault.adapter.write(
				`${app.vault.configDir}/snippets/${fileName}`,
				".a { color: rgb(255, 0, 0); }",
			);
			const leaf = app.workspace.openPopoutLeaf();
			await leaf.setViewState({
				type: "css-editor-view",
				state: { file: fileName },
				active: true,
			});
		}, fileName);
		await browser.waitUntil(
			async () => (await browser.getWindowHandles()).length > 1,
		);
		const popoutWindow = (await browser.getWindowHandles()).find(
			(handle) => handle !== mainWindow,
		)!;
		await browser.switchToWindow(popoutWindow);

		try {
			await CssEditorView.waitForFocus();
			await ColorPicker.open(1);
			await ColorPicker.setField(1, "128");
			await expect(CssEditorView.lineEl(1)).toHaveText(
				".a { color: rgb(255, 128, 0); }",
			);

			await ColorPicker.swatchEl(1).click();
			await expect(ColorPicker.popoverEl).not.toExist();
		} finally {
			// Close it through Obsidian; closing the window directly breaks later tests
			await browser.switchToWindow(mainWindow);
			await browser.executeObsidian(({ app }) => {
				app.workspace.iterateAllLeaves((leaf) => {
					if (leaf.view.containerEl.win !== window) leaf.detach();
				});
			});
			await browser.waitUntil(
				async () => (await browser.getWindowHandles()).length === 1,
			);
		}
	});
});

describe("color variable swatches", function () {
	beforeEach(async () => {
		await browser.keys(Key.Escape); // Close any open modals/menus
		await obsidianPage.loadWorkspaceLayout("empty");
	});

	it("shows a read-only swatch for a color variable", async () => {
		await openSnippet(".a { color: var(--text-accent); }");
		await expect(ColorPicker.swatchEl(1)).toHaveElementClass("is-readonly");
		expect(await ColorPicker.getSwatchColor(1)).toBe(
			await ColorPicker.computeColor("var(--text-accent)"),
		);

		await ColorPicker.swatchEl(1).click();
		await expect(ColorPicker.popoverEl).not.toExist();
	});

	it("resolves bare rgb variables, wrapped variables and fallbacks", async () => {
		// Themes often define colors as bare RGB values for use in rgb()
		await browser.execute(() =>
			document.body.setCssProps({
				"--css-editor-test-rgb": "0, 128, 255",
			}),
		);
		try {
			await openSnippet(
				".a { --callout-color: var(--css-editor-test-rgb); }",
				".b { color: rgb(var(--css-editor-test-rgb)); }",
				".c { color: var(--does-not-exist, #ff0000); }",
			);
			await expect(ColorPicker.swatchEl(1)).toHaveElementClass(
				"is-readonly",
			);
			expect(await ColorPicker.getSwatchColor(1)).toBe(
				"rgb(0, 128, 255)",
			);
			expect(await ColorPicker.getSwatchColor(2)).toBe(
				"rgb(0, 128, 255)",
			);
			await expect(ColorPicker.swatchEls(2)).toBeElementsArrayOfSize(1);
			expect(await ColorPicker.getSwatchColor(3)).toBe("rgb(255, 0, 0)");
			await expect(ColorPicker.swatchEls(3)).toBeElementsArrayOfSize(1);
		} finally {
			await browser.execute(() =>
				document.body.setCssProps({ "--css-editor-test-rgb": "" }),
			);
		}
	});

	it("shows no swatch for unknown or non-color variables", async () => {
		await openSnippet(
			".a { color: red; }",
			".b { color: var(--does-not-exist); }",
			".c { width: var(--size-4-2); }",
		);
		await expect(ColorPicker.swatchEl(1)).toExist();
		await expect(ColorPicker.swatchEl(2)).not.toExist();
		await expect(ColorPicker.swatchEl(3)).not.toExist();
	});

	it("updates when CSS changes", async () => {
		await openSnippet(
			"body { --css-editor-test-color: #00ff00; }",
			".a { color: var(--css-editor-test-color); }",
		);
		await expect(ColorPicker.swatchEl(1)).toExist();
		await expect(ColorPicker.swatchEl(2)).not.toExist();

		await browser.executeObsidianCommand(
			"css-editor:toggle-css-snippet-enabled-status",
		);
		try {
			await expect(ColorPicker.swatchEl(2)).toExist();
			expect(await ColorPicker.getSwatchColor(2)).toBe("rgb(0, 255, 0)");
		} finally {
			await browser.executeObsidianCommand(
				"css-editor:toggle-css-snippet-enabled-status",
			);
		}
		await expect(ColorPicker.swatchEl(2)).not.toExist();
	});
});

describe("color picker lifecycle", function () {
	beforeEach(async () => {
		await browser.keys(Key.Escape); // Close any open modals/menus
		await obsidianPage.loadWorkspaceLayout("empty");
	});

	it("closes when its tab is closed", async () => {
		await openSnippet(".a { color: red; }");
		await ColorPicker.open(1);

		await browser.executeObsidianCommand("workspace:close");
		await expect(CssEditorView.activeEditorEl).not.toExist();
		await expect(ColorPicker.popoverEl).not.toExist();
	});

	it("closes when another file is opened in its tab", async () => {
		await openSnippet(".a { color: red; }");
		await ColorPicker.open(1);

		await QuickSwitcherModal.open();
		await expect(ColorPicker.popoverEl).toExist();
		await QuickSwitcherModal.enterSnippetName("existing-snippet-1.css");
		await browser.keys(Key.Enter);
		await expect(CssEditorView.titleEl).toHaveText("existing-snippet-1");
		await expect(ColorPicker.popoverEl).not.toExist();
	});

	// Keep last: reloads the plugin
	it("closes when the plugin is disabled", async () => {
		await openSnippet(".a { color: red; }");
		await ColorPicker.open(1);

		await obsidianPage.disablePlugin("css-editor");
		try {
			await expect(ColorPicker.popoverEl).not.toExist();
		} finally {
			await obsidianPage.enablePlugin("css-editor");
		}
	});
});
