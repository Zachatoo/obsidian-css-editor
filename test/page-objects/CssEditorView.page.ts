import { clickWhenStable, waitForStable } from "./helpers";
import Notice from "./Notice.page";
import QuickSwitcherModal from "./QuickSwitcherModal.page";
import { Key } from "webdriverio";

class CssEditorView {
	get activeEditorEl() {
		return browser.$(
			".workspace-leaf.mod-active .workspace-leaf-content[data-type=css-editor-view]",
		);
	}
	lineEl(line: number) {
		return this.activeEditorEl.$(
			`.cm-content > .cm-line:nth-child(${line})`,
		);
	}
	get titleEl() {
		return this.activeEditorEl.$(".view-header-title");
	}
	get moreOptionsButtonEl() {
		return this.activeEditorEl.$(
			'.view-actions .view-action[aria-label="More options"]',
		);
	}
	get menuEl() {
		return browser.$(".menu");
	}
	get renameMenuItemEl() {
		return this.menuEl.$(".menu-item-title=Rename...");
	}
	get enableSnippetMenuItemEl() {
		return this.menuEl.$(".menu-item-title=Enable snippet");
	}
	get disableSnippetMenuItemEl() {
		return this.menuEl.$(".menu-item-title=Disable snippet");
	}
	get deleteMenuItemEl() {
		return this.menuEl.$(".menu-item-title=Delete snippet");
	}

	async openSnippetWithContent(fileName: string, content: string) {
		await browser.executeObsidian(
			async ({ app }, fileName, content) => {
				await app.vault.adapter.write(
					`${app.vault.configDir}/snippets/${fileName}`,
					content,
				);
			},
			fileName,
			content,
		);
		await QuickSwitcherModal.open();
		await QuickSwitcherModal.enterSnippetName(fileName);
		await browser.keys(Key.Enter);
		await QuickSwitcherModal.modalEl.waitForDisplayed({ reverse: true });
		await expect(this.titleEl).toHaveText(fileName.replace(/\.css$/, ""));
		await this.waitForFocus();
	}

	async waitForFocus() {
		await browser.waitUntil(() =>
			browser.execute(
				() =>
					!!document.activeElement?.closest(
						".workspace-leaf.mod-active .workspace-leaf-content[data-type=css-editor-view] .cm-editor",
					),
			),
		);
	}

	/** Scroll to the end and measure the last rendered line against the mobile navbar. */
	async scrollToEnd() {
		return browser.execute(() => {
			const scrollerEl = document.querySelector(
				".workspace-leaf.mod-active .workspace-leaf-content[data-type=css-editor-view] .cm-scroller",
			)!;
			scrollerEl.scrollTop = scrollerEl.scrollHeight;
			const lineEl = scrollerEl.querySelector(".cm-line:last-child");
			return {
				text: lineEl?.textContent,
				lineBottom: lineEl?.getBoundingClientRect().bottom ?? Infinity,
				// Unlike the bounding rect, offsetTop ignores the transform that
				// hides the navbar, so this is where it sits when visible
				navbarTop:
					document.querySelector<HTMLElement>(".mobile-navbar")!
						.offsetTop,
			};
		});
	}

	/** The cursor's offset within its line. */
	async getCursorColumn(): Promise<number> {
		return browser.execute(() => {
			const selection = document.getSelection();
			const node = selection?.focusNode;
			const lineEl = (
				node?.nodeType === Node.ELEMENT_NODE
					? (node as Element)
					: node?.parentElement
			)?.closest(".cm-line");
			if (!selection || !node || !lineEl) return -1;
			const range = document.createRange();
			range.setStart(lineEl, 0);
			range.setEnd(node, selection.focusOffset);
			return range.toString().length;
		});
	}

	private async waitForTitleFocus() {
		await browser.waitUntil(async () => {
			return browser.execute(() => {
				const titleEl = activeDocument.querySelector(
					".workspace-leaf.mod-active .workspace-leaf-content[data-type=css-editor-view] .view-header-title",
				);
				return titleEl === activeDocument.activeElement;
			});
		});
	}

	async renameWithF2(newName: string) {
		// Let the view's initial editor autofocus timer finish so it doesn't
		// steal focus from the title immediately after F2.
		// eslint-disable-next-line wdio/no-pause -- no element state to wait on during the transition
		await browser.pause(250);
		await this.waitForFocus();

		await browser.keys(Key.F2);
		await this.waitForTitleFocus();
		await browser.keys([Key.Ctrl, "a"]); // Select all
		await browser.keys(newName);
		await browser.keys(Key.Enter);
	}

	async openMenu() {
		await Notice.dismissAll();
		await clickWhenStable(this.moreOptionsButtonEl);
		await waitForStable(this.menuEl);
	}

	async selectMenuAction(action: "rename" | "enable" | "disable" | "delete") {
		await this.openMenu();

		switch (action) {
			case "rename":
				await this.renameMenuItemEl.waitForDisplayed();
				await clickWhenStable(this.renameMenuItemEl);
				break;
			case "enable":
				await this.enableSnippetMenuItemEl.waitForDisplayed();
				await clickWhenStable(this.enableSnippetMenuItemEl);
				break;
			case "disable":
				await this.disableSnippetMenuItemEl.waitForDisplayed();
				await clickWhenStable(this.disableSnippetMenuItemEl);
				break;
			case "delete":
				await this.deleteMenuItemEl.waitForDisplayed();
				await clickWhenStable(this.deleteMenuItemEl);
				break;
		}

		await this.menuEl.waitForDisplayed({ reverse: true });
	}
}

export default new CssEditorView();
