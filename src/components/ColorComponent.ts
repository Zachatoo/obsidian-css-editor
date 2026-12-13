import Color, { type ColorInstance } from "color";
import { App, Component, Modal, Platform, ValueComponent } from "obsidian";
import { ColorPicker } from "src/components/ColorPicker";
import {
	type ColorFormat,
	formatColor,
	getColorFormat,
} from "src/utils/colors";

export type ColorPickerOwner = Component & { app: App };

let activePopover: ColorPopover | null = null;

export function closeColorPopover(owner: Component) {
	if (activePopover?.owner === owner) activePopover.close();
}

/**
 * Replacement for Obsidian's `ColorComponent` that supports alpha. Popovers
 * are added as children of `owner`, so they close when it unloads. On phones
 * the picker opens in a modal instead.
 */
export class ColorComponent extends ValueComponent<string> {
	swatchEl: HTMLElement;
	private color: ColorInstance = Color("#000000");
	private format: ColorFormat = "hex";
	private changeCallback?: (value: string) => unknown;
	private dismissCallback?: () => unknown;
	private ignoreNextClick = false;

	constructor(
		containerEl: HTMLElement,
		private owner: ColorPickerOwner,
	) {
		super();
		this.swatchEl = containerEl.createSpan({
			cls: "css-editor-color-swatch",
			attr: { role: "button", tabindex: "0", "aria-label": "Edit color" },
		});
		this.swatchEl.addEventListener("pointerdown", () => {
			if (activePopover) {
				activePopover.close();
				this.ignoreNextClick = true;
			}
		});
		this.swatchEl.addEventListener("click", (e) => {
			e.preventDefault();
			if (this.ignoreNextClick) {
				this.ignoreNextClick = false;
				return;
			}
			this.openPopover();
		});
		this.swatchEl.addEventListener("keydown", (e) => {
			if (e.key !== "Enter" && e.key !== " ") return;
			e.preventDefault();
			if (activePopover) {
				activePopover.dismiss();
			} else {
				this.openPopover();
			}
		});
		this.render();
	}

	setDisabled(disabled: boolean): this {
		super.setDisabled(disabled);
		this.swatchEl.toggleClass("is-disabled", disabled);
		this.swatchEl.setAttr("aria-disabled", disabled ? "true" : "false");
		return this;
	}

	getValue(): string {
		return formatColor(this.color, this.format);
	}

	setValue(value: string): this {
		try {
			this.color = Color(value);
			this.format = getColorFormat(value);
		} catch {
			return this;
		}
		this.render();
		return this;
	}

	onChange(callback: (value: string) => unknown): this {
		this.changeCallback = callback;
		return this;
	}

	/** Called when the user closes the popover with the keyboard. */
	onDismiss(callback: () => unknown): this {
		this.dismissCallback = callback;
		return this;
	}

	private openPopover() {
		if (this.disabled) return;
		activePopover?.close();
		const popover = new ColorPopover(
			this.owner,
			this.swatchEl,
			this.color,
			this.format,
			(color, format) => {
				this.color = color;
				this.format = format;
				this.render();
				this.changeCallback?.(this.getValue());
			},
			() => this.dismissCallback?.(),
		);
		activePopover = popover;
		this.owner.addChild(popover);
	}

	private render() {
		this.swatchEl.setCssProps({ "--swatch-color": this.color.string() });
	}
}

class ColorPopover extends Component {
	private el?: HTMLElement;
	private picker?: ColorPicker;
	private modal?: ColorPickerModal;
	private closed = false;
	private doc: Document;
	private win: Window;

	constructor(
		readonly owner: ColorPickerOwner,
		private anchorEl: HTMLElement,
		private color: ColorInstance,
		private format: ColorFormat,
		private onInput: (color: ColorInstance, format: ColorFormat) => void,
		private onDismiss: () => void,
	) {
		super();
		this.doc = anchorEl.doc;
		this.win = anchorEl.win;
	}

	onload() {
		if (Platform.isPhone) {
			// Phones use a modal instead of a popover
			this.modal = new ColorPickerModal(
				this.owner.app,
				this.color,
				this.format,
				this.onInput,
				() => {
					this.modal = undefined;
					this.close();
				},
			);
			this.modal.open();
			return;
		}

		this.el = this.doc.body.createDiv("css-editor-color-popover");
		this.picker = new ColorPicker(
			this.el,
			this.color,
			this.format,
			this.onInput,
		);
		this.position();
		this.picker.focus();
		this.registerDomEvent(this.doc, "pointerdown", this.onPointerDown, {
			capture: true,
		});
		this.registerDomEvent(this.doc, "keydown", this.onKeyDown, {
			capture: true,
		});
		this.registerDomEvent(this.doc, "scroll", this.onScroll, {
			capture: true,
		});
		this.registerDomEvent(this.win, "resize", () => this.close());
	}

	onunload() {
		this.closed = true;
		const modal = this.modal;
		this.modal = undefined;
		modal?.close();
		this.picker?.destroy();
		this.el?.remove();
		if (activePopover === this) activePopover = null;
	}

	close() {
		if (this.closed) return;
		this.owner.removeChild(this);
	}

	dismiss() {
		this.close();
		this.onDismiss();
	}

	private position() {
		if (!this.el) return;
		const anchor = this.anchorEl.getBoundingClientRect();
		const { offsetWidth: width, offsetHeight: height } = this.el;
		const margin = 4;
		const viewportWidth = this.doc.documentElement.clientWidth;
		const viewportHeight = this.doc.documentElement.clientHeight;

		let top = anchor.bottom + margin;
		if (
			top + height > viewportHeight &&
			anchor.top - margin - height >= 0
		) {
			top = anchor.top - margin - height;
		}
		const left = Math.max(
			margin,
			Math.min(anchor.left, viewportWidth - width - margin),
		);
		this.el.setCssStyles({ top: `${top}px`, left: `${left}px` });
	}

	private onPointerDown = (e: PointerEvent) => {
		const target = e.target as Node | null;
		if (target && this.el?.contains(target)) return;
		if (
			target?.instanceOf(Element) &&
			target.closest(".css-editor-color-swatch")
		) {
			return;
		}
		this.close();
	};

	private onKeyDown = (e: KeyboardEvent) => {
		if (e.key !== "Escape") return;
		e.preventDefault();
		e.stopPropagation();
		this.dismiss();
	};

	private onScroll = (e: Event) => {
		const target = e.target as Node | null;
		if (target && this.el?.contains(target)) return;
		this.close();
	};
}

class ColorPickerModal extends Modal {
	private picker?: ColorPicker;

	constructor(
		app: App,
		private color: ColorInstance,
		private format: ColorFormat,
		private onInput: (color: ColorInstance, format: ColorFormat) => void,
		private onClosed: () => void,
	) {
		super(app);
		// Refocusing the editor would bring the on-screen keyboard back
		this.shouldRestoreSelection = false;
	}

	async onOpen() {
		await super.onOpen();
		this.modalEl.addClass("css-editor-color-modal");
		this.setTitle("Color");
		this.picker = new ColorPicker(
			this.contentEl,
			this.color,
			this.format,
			this.onInput,
		);
		this.picker.focus();
	}

	onClose() {
		super.onClose();
		this.picker?.destroy();
		this.contentEl.empty();
		this.onClosed();
	}
}
