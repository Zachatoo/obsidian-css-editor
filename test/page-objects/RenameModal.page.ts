import { clickWhenStable } from "./helpers";
class RenameModal {
	get modalEl() {
		return browser.$(".css-editor-rename-modal");
	}
	get inputEl() {
		return this.modalEl.$("input");
	}
	get saveButtonEl() {
		return this.modalEl.$("button.mod-cta");
	}
	get cancelButtonEl() {
		return this.modalEl.$("button=Cancel");
	}

	async enterSnippetName(name: string) {
		await this.inputEl.waitForDisplayed();
		await this.inputEl.setValue(name);
	}

	async save() {
		await clickWhenStable(this.saveButtonEl);
		await this.modalEl.waitForDisplayed({ reverse: true });
	}

	async cancel() {
		await clickWhenStable(this.cancelButtonEl);
		await this.modalEl.waitForDisplayed({ reverse: true });
	}
}

export default new RenameModal();
