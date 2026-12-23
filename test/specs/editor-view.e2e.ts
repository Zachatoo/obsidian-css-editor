import { browser } from "@wdio/globals";
import { obsidianPage } from "wdio-obsidian-service";
import { Key } from "webdriverio";
import QuickSwitcherModal from "../page-objects/QuickSwitcherModal.page";
import CssEditorView from "../page-objects/CssEditorView.page";
import RenameModal from "../page-objects/RenameModal.page";
import Workspace from "../page-objects/Workspace.page";
import DeleteConfirmModal from "../page-objects/DeleteConfirmModal.page";
import Notice from "../page-objects/Notice.page";
import EmptyStateViewPage from "test/page-objects/EmptyStateView.page";

describe("editor view", function () {
	beforeEach(async () => {
		await browser.keys(Key.Escape); // Close any open modals/menus
		await obsidianPage.loadWorkspaceLayout("empty");
	});

	it("can rename with f2 keybind", async function () {
		const platform = await obsidianPage.getPlatform();
		if (platform.isMobile) {
			this.skip();
		}
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue("existing-snippet-1.css");
		await browser.keys(Key.Enter);
		await QuickSwitcherModal.modalEl.waitForDisplayed({ reverse: true });
		await expect(CssEditorView.titleEl).toHaveText("existing-snippet-1");
		await CssEditorView.waitForFocus();

		const newName = `renamed-snippet-${Date.now()}`;
		await CssEditorView.renameWithF2(newName);

		await Workspace.expectActiveTabToHaveText(newName);
		await expect(CssEditorView.titleEl).toHaveText(newName);
	});

	it("can rename with view header action", async () => {
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue("existing-snippet-1.css");
		await browser.keys(Key.Enter);
		await expect(CssEditorView.titleEl).toHaveText("existing-snippet-1");

		const newName = `renamed-snippet-${Date.now()}`;
		await CssEditorView.selectMenuAction("rename");
		await RenameModal.enterSnippetName(newName);
		await RenameModal.save();

		await Workspace.expectActiveTabToHaveText(newName);
		await expect(CssEditorView.titleEl).toHaveText(newName);
	});

	it("can toggle status with command", async () => {
		// Open an existing snippet
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue("existing-snippet-1.css");
		await browser.keys(Key.Enter);
		await expect(CssEditorView.titleEl).toHaveText("existing-snippet-1");

		// Check initial state by opening menu
		await CssEditorView.openMenu();
		const initialIsEnabled =
			await CssEditorView.disableSnippetMenuItemEl.isDisplayed();
		await browser.keys(Key.Escape); // Close menu

		// Toggle status with command
		await browser.executeObsidianCommand(
			"css-editor:toggle-css-snippet-enabled-status",
		);

		// Verify status changed
		await CssEditorView.openMenu();
		if (initialIsEnabled) {
			await expect(CssEditorView.enableSnippetMenuItemEl).toBeDisplayed();
		} else {
			await expect(
				CssEditorView.disableSnippetMenuItemEl,
			).toBeDisplayed();
		}
		await browser.keys(Key.Escape); // Close menu

		// Toggle back
		await browser.executeObsidianCommand(
			"css-editor:toggle-css-snippet-enabled-status",
		);

		// Verify it's back to original state
		await CssEditorView.openMenu();
		if (initialIsEnabled) {
			await expect(
				CssEditorView.disableSnippetMenuItemEl,
			).toBeDisplayed();
		} else {
			await expect(CssEditorView.enableSnippetMenuItemEl).toBeDisplayed();
		}
	});

	it("can toggle status with view header action", async () => {
		// Ensure a deterministic initial state
		await browser.executeObsidian(({ app }) => {
			app.customCss?.setCssEnabledStatus?.("existing-snippet-1", true);
		});

		// Open an existing snippet
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue("existing-snippet-1.css");
		await browser.keys(Key.Enter);
		await expect(CssEditorView.titleEl).toHaveText("existing-snippet-1");

		// Toggle from enabled -> disabled
		await CssEditorView.selectMenuAction("disable");

		// Verify status changed
		await CssEditorView.openMenu();
		await expect(CssEditorView.enableSnippetMenuItemEl).toBeDisplayed();
		await browser.keys(Key.Escape); // Close menu

		// Toggle back from disabled -> enabled
		await CssEditorView.selectMenuAction("enable");

		// Verify it's back to original state
		await CssEditorView.openMenu();
		await expect(CssEditorView.disableSnippetMenuItemEl).toBeDisplayed();
	});

	it("can delete with command without confirmation", async () => {
		// Disable delete confirmation prompt
		await browser.executeObsidian(
			async ({ plugins }, settings) => {
				Object.assign(plugins.cssEditor.settings, settings);
				await plugins.cssEditor.saveSettings();
			},
			{ promptDelete: false },
		);

		// Create a snippet to delete
		const snippetName = `delete-cmd-test-${Date.now()}`;
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue(snippetName);
		await browser.keys(Key.Enter);
		await expect(CssEditorView.titleEl).toHaveText(snippetName);

		// Delete with command
		await browser.executeObsidianCommand("css-editor:delete-css-snippet");
		await expect(EmptyStateViewPage.contentEl).toBeDisplayed();

		// Verify deletion - quick switcher should show no matches
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue(snippetName);
		await QuickSwitcherModal.expectNoSnippetsFound();
	});

	it("can delete with command with confirmation", async () => {
		// Ensure delete confirmation prompt is enabled
		await browser.executeObsidian(
			async ({ plugins }, settings) => {
				Object.assign(plugins.cssEditor.settings, settings);
				await plugins.cssEditor.saveSettings();
			},
			{ promptDelete: true },
		);

		// Create a snippet to delete
		const snippetName = `delete-cmd-confirm-test-${Date.now()}`;
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue(snippetName);
		await browser.keys(Key.Enter);
		await expect(CssEditorView.titleEl).toHaveText(snippetName);
		await Notice.dismissAll();

		// Delete with command - should show confirmation modal
		await browser.executeObsidianCommand("css-editor:delete-css-snippet");

		// Confirm deletion
		await DeleteConfirmModal.confirmDelete();
		await expect(EmptyStateViewPage.contentEl).toBeDisplayed();

		// Verify deletion
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue(snippetName);
		await QuickSwitcherModal.expectNoSnippetsFound();
	});

	it("can delete with view header action without confirmation", async () => {
		// Disable delete confirmation prompt
		await browser.executeObsidian(
			async ({ plugins }, settings) => {
				Object.assign(plugins.cssEditor.settings, settings);
				await plugins.cssEditor.saveSettings();
			},
			{ promptDelete: false },
		);

		// Create a snippet to delete
		const snippetName = `delete-view-test-${Date.now()}`;
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue(snippetName);
		await browser.keys(Key.Enter);
		await expect(CssEditorView.titleEl).toHaveText(snippetName);

		// Delete with view header action
		await CssEditorView.selectMenuAction("delete");
		await expect(EmptyStateViewPage.contentEl).toBeDisplayed();

		// Verify deletion
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue(snippetName);
		await QuickSwitcherModal.expectNoSnippetsFound();
	});

	it("can delete with view header action with confirmation", async () => {
		// Ensure delete confirmation prompt is enabled
		await browser.executeObsidian(
			async ({ plugins }, settings) => {
				Object.assign(plugins.cssEditor.settings, settings);
				await plugins.cssEditor.saveSettings();
			},
			{ promptDelete: true },
		);

		// Create a snippet to delete
		const snippetName = `delete-view-confirm-test-${Date.now()}`;
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue(snippetName);
		await browser.keys(Key.Enter);
		await expect(CssEditorView.titleEl).toHaveText(snippetName);
		await Notice.dismissAll();

		// Delete with view header action - should show confirmation modal
		await CssEditorView.selectMenuAction("delete");

		// Confirm deletion
		await DeleteConfirmModal.confirmDelete();
		await expect(EmptyStateViewPage.contentEl).toBeDisplayed();

		// Verify deletion
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.inputEl.setValue(snippetName);
		await QuickSwitcherModal.expectNoSnippetsFound();
	});

	describe("mobile navbar", () => {
		const setNavConfig = (
			floatingNavigation: boolean,
			autoFullScreen: boolean,
		) =>
			browser.executeObsidian(
				({ app }, floating, fullScreen) => {
					const vault = app.vault as unknown as {
						setConfig(key: string, value: unknown): void;
					};
					vault.setConfig("floatingNavigation", floating);
					vault.setConfig("autoFullScreen", fullScreen);
				},
				floatingNavigation,
				autoFullScreen,
			);

		before(async function () {
			const platform = await obsidianPage.getPlatform();
			if (!platform.isPhone) this.skip();
		});

		after(async () => {
			await setNavConfig(true, true);
		});

		for (const [floatingNavigation, autoFullScreen] of [
			[true, true],
			[true, false],
			[false, true],
			[false, false],
		] as const) {
			it(`does not cover the last line (floating navigation: ${floatingNavigation}, full screen: ${autoFullScreen})`, async () => {
				await setNavConfig(floatingNavigation, autoFullScreen);
				const lines = Array.from(
					{ length: 100 },
					(_, i) => `.line-${i + 1} {}`,
				);
				await CssEditorView.openSnippetWithContent(
					"long-snippet.css",
					lines.join("\n"),
				);

				// Poll since CodeMirror renders the last lines after scrolling
				await browser.waitUntil(
					async () => {
						const { text, lineBottom, navbarTop } =
							await CssEditorView.scrollToEnd();
						return (
							text === ".line-100 {}" && lineBottom <= navbarTop
						);
					},
					{ timeoutMsg: "last line is covered by the navbar" },
				);
			});
		}
	});

	// TODO: Implement
	it.skip("respects line wrap setting", async () => {});

	// TODO: Implement
	it.skip("respects indent size setting", async () => {});

	// TODO: Implement
	it.skip("respects relative line numbers setting", async () => {});
});
