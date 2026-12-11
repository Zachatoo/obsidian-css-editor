import { clickWhenStable } from "./helpers";
import Notice from "./Notice.page";

class DeleteConfirmModal {
	get modalEl() {
		return browser.$(".css-editor-delete-confirm-modal");
	}
	get deleteButtonEl() {
		return this.modalEl.$("button=Delete");
	}
	get cancelButtonEl() {
		return this.modalEl.$("button=Cancel");
	}
	get dontAskAgainCheckboxEl() {
		return this.modalEl.$('input[type="checkbox"]');
	}

	async confirmDelete(dontAskAgain = false) {
		await this.modalEl.waitForDisplayed();
		await Notice.dismissAll();
		if (dontAskAgain) {
			await clickWhenStable(this.dontAskAgainCheckboxEl);
		}
		await clickWhenStable(this.deleteButtonEl);
		await this.modalEl.waitForDisplayed({ reverse: true });
	}

	async cancel() {
		await this.modalEl.waitForDisplayed();
		await clickWhenStable(this.cancelButtonEl);
		await this.modalEl.waitForDisplayed({ reverse: true });
	}
}

export default new DeleteConfirmModal();
