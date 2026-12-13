import Color, { type ColorInstance } from "color";
import { Component, ValueComponent } from "obsidian";
import { ColorPicker } from "src/components/ColorPicker";
import {
	type ColorFormat,
	formatColor,
	getColorFormat,
} from "src/utils/colors";

let activePopover: ColorPopover | null = null;

export function closeColorPopover(owner: Component) {
	if (activePopover?.owner === owner) activePopover.close();
}

/**
 * Replacement for Obsidian's `ColorComponent` that supports alpha. Popovers
 * are added as children of `owner`, so they close when it unloads.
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
		private owner: Component,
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
	private el!: HTMLElement;
	private picker!: ColorPicker;
	private doc: Document;
	private win: Window;

	constructor(
		readonly owner: Component,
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
		this.picker.destroy();
		this.el.remove();
		if (activePopover === this) activePopover = null;
	}

	close() {
		this.owner.removeChild(this);
	}

	dismiss() {
		this.close();
		this.onDismiss();
	}

	private position() {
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
		if (target && this.el.contains(target)) return;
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
		if (target && this.el.contains(target)) return;
		this.close();
	};
}
