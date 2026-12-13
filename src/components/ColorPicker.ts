import Color, { type ColorInstance } from "color";
import { DropdownComponent, ExtraButtonComponent, Platform } from "obsidian";
import {
	type ColorFormat,
	colorFormats,
	formatColor,
	getColorFormat,
	isColorFormat,
} from "src/utils/colors";

interface Hsva {
	h: number;
	s: number;
	v: number;
	a: number;
}

// Not in TypeScript's DOM lib yet
interface EyeDropperConstructor {
	new (): { open(): Promise<{ sRGBHex: string }> };
}

/** State is HSV so hue isn't lost for greys. */
export class ColorPicker {
	readonly el: HTMLElement;
	private hsva: Hsva;
	private svEl: HTMLElement;
	private hueEl: HTMLElement;
	private alphaEl: HTMLElement;
	private formatDropdown: DropdownComponent;
	private fieldsEl: HTMLElement;
	private fieldInputs: HTMLInputElement[] = [];
	private pendingFrame: number | null = null;
	private destroyed = false;

	constructor(
		containerEl: HTMLElement,
		color: ColorInstance,
		private format: ColorFormat,
		private onChange: (color: ColorInstance, format: ColorFormat) => void,
	) {
		this.hsva = toHsva(color);
		this.el = containerEl.createDiv("css-editor-color-picker");

		this.svEl = this.el.createDiv({
			cls: "css-editor-color-picker-sv",
			attr: {
				tabindex: "0",
				role: "slider",
				"aria-label": "Saturation and brightness",
			},
		});
		this.svEl.createDiv("css-editor-color-picker-handle");
		onDrag(this.svEl, (x, y) => this.set({ s: x, v: 1 - y }));
		onArrowKeys(this.svEl, (dx, dy) =>
			this.set({
				s: clamp(this.hsva.s + dx / 100),
				v: clamp(this.hsva.v - dy / 100),
			}),
		);

		this.hueEl = this.createBar("css-editor-color-picker-hue", "Hue");
		onDrag(this.hueEl, (x) => this.set({ h: x * 360 }));
		onArrowKeys(this.hueEl, (dx, dy) =>
			this.set({ h: clamp(this.hsva.h + dx - dy, 0, 360) }),
		);

		this.alphaEl = this.createBar(
			"css-editor-color-picker-alpha",
			"Opacity",
		);
		onDrag(this.alphaEl, (x) => this.set({ a: x }));
		onArrowKeys(this.alphaEl, (dx, dy) =>
			this.set({ a: clamp(this.hsva.a + (dx - dy) / 100) }),
		);

		const footerEl = this.el.createDiv("css-editor-color-picker-footer");
		this.fieldsEl = footerEl.createDiv("css-editor-color-picker-fields");
		const controlsEl = footerEl.createDiv(
			"css-editor-color-picker-controls",
		);
		this.formatDropdown = new DropdownComponent(controlsEl)
			.addOptions(colorFormats)
			.setValue(format)
			.onChange((value) => {
				if (isColorFormat(value)) this.setFormat(value);
			});
		this.formatDropdown.selectEl.setAttr("aria-label", "Color format");

		const EyeDropper = (
			this.el.win as unknown as { EyeDropper?: EyeDropperConstructor }
		).EyeDropper;
		if (EyeDropper && !Platform.isMobile) {
			new ExtraButtonComponent(controlsEl)
				.setIcon("pipette")
				.setTooltip("Pick color from screen")
				.onClick(() => {
					new EyeDropper()
						.open()
						.then(({ sRGBHex }) =>
							this.setColor(Color(sRGBHex).alpha(this.hsva.a)),
						)
						.catch(() => {});
				});
		}

		this.buildFields();
		this.render();
	}

	focus() {
		this.svEl.focus();
	}

	destroy() {
		this.destroyed = true;
		if (this.pendingFrame !== null) {
			this.el.win.cancelAnimationFrame(this.pendingFrame);
			this.pendingFrame = null;
		}
	}

	private createBar(cls: string, label: string): HTMLElement {
		const barEl = this.el.createDiv({
			cls: ["css-editor-color-picker-bar", cls],
			attr: { tabindex: "0", role: "slider", "aria-label": label },
		});
		barEl.createDiv("css-editor-color-picker-handle");
		return barEl;
	}

	private setColor(color: ColorInstance, hue?: number) {
		const next = toHsva(color);
		if (hue !== undefined) {
			next.h = hue;
		} else if (next.s === 0 || next.v === 0) {
			next.h = this.hsva.h;
		}
		this.hsva = next;
		this.render();
		this.scheduleChange();
	}

	private setFormat(format: ColorFormat) {
		if (format === this.format) return;
		this.format = format;
		this.formatDropdown.setValue(format);
		this.buildFields();
		this.render();
		this.scheduleChange();
	}

	private buildFields() {
		this.fieldsEl.empty();
		this.fieldInputs = [];

		if (this.format === "hex") {
			const input = this.createField("HEX", "Hex", "text");
			input.addEventListener("change", () => {
				let value = input.value.trim();
				if (/^[0-9a-f]{3,8}$/i.test(value)) value = `#${value}`;
				try {
					this.setColor(Color(value));
					this.setFormat(getColorFormat(value));
				} catch {
					this.render();
				}
			});
			return;
		}

		for (const channel of formatChannels[this.format]) {
			const input = this.createField(
				channel.label,
				channel.name,
				"number",
			);
			input.setAttrs({ min: 0, max: channel.max, step: channel.step });
			input.addEventListener("input", () => this.applyChannels());
		}
	}

	private createField(
		label: string,
		name: string,
		type: "text" | "number",
	): HTMLInputElement {
		const fieldEl = this.fieldsEl.createEl("label", {
			cls: "css-editor-color-picker-field",
		});
		const input = fieldEl.createEl("input", {
			type,
			attr: { "aria-label": name, spellcheck: "false" },
		});
		fieldEl.createSpan({ text: label });
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter") input.blur();
		});
		input.addEventListener("blur", () => this.render());
		this.fieldInputs.push(input);
		return input;
	}

	private applyChannels() {
		const values = this.fieldInputs.map((input) => input.valueAsNumber);
		if (values.length !== 4 || values.some((value) => isNaN(value))) return;
		const [x, y, z, a] = values as [number, number, number, number];
		if (this.format === "rgb") {
			this.setColor(
				Color.rgb(
					clamp(x, 0, 255),
					clamp(y, 0, 255),
					clamp(z, 0, 255),
				).alpha(clamp(a)),
			);
		} else if (this.format === "hsl") {
			const h = clamp(x, 0, 360);
			this.setColor(
				Color.hsl(h, clamp(y, 0, 100), clamp(z, 0, 100)).alpha(
					clamp(a),
				),
				h,
			);
		}
	}

	private channelValues(color: ColorInstance): number[] {
		const a = Math.round(this.hsva.a * 100) / 100;
		if (this.format === "rgb") {
			const [r = 0, g = 0, b = 0] = color.rgb().round().array();
			return [r, g, b, a];
		}
		const [, s = 0, l = 0] = color.hsl().round().array();
		return [Math.round(this.hsva.h), s, l, a];
	}

	private set(partial: Partial<Hsva>) {
		this.hsva = { ...this.hsva, ...partial };
		this.render();
		this.scheduleChange();
	}

	private toColor(): ColorInstance {
		const { h, s, v, a } = this.hsva;
		return Color.hsv(h, s * 100, v * 100).alpha(a);
	}

	private scheduleChange() {
		if (this.destroyed || this.pendingFrame !== null) return;
		this.pendingFrame = this.el.win.requestAnimationFrame(() => {
			this.pendingFrame = null;
			if (!this.destroyed) this.onChange(this.toColor(), this.format);
		});
	}

	private render() {
		const { h, s, v, a } = this.hsva;
		const color = this.toColor();
		this.el.setCssProps({
			"--picker-hue": `hsl(${h}, 100%, 50%)`,
			"--picker-color": color.alpha(1).rgb().string(),
			"--picker-sv-x": `${s * 100}%`,
			"--picker-sv-y": `${(1 - v) * 100}%`,
			"--picker-hue-x": `${(h / 360) * 100}%`,
			"--picker-alpha-x": `${a * 100}%`,
		});
		this.svEl.setAttr(
			"aria-valuetext",
			`Saturation ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`,
		);
		setSliderAria(this.hueEl, Math.round(h), 360, `${Math.round(h)}°`);
		setSliderAria(
			this.alphaEl,
			Math.round(a * 100),
			100,
			`${Math.round(a * 100)}%`,
		);
		const active = this.el.doc.activeElement;
		const values =
			this.format === "hex"
				? [formatColor(color, "hex")]
				: this.channelValues(color);
		this.fieldInputs.forEach((input, i) => {
			if (input !== active) input.value = String(values[i] ?? "");
		});
	}
}

interface Channel {
	label: string;
	name: string;
	max: number;
	step: number;
}

const alphaChannel: Channel = { label: "A", name: "Alpha", max: 1, step: 0.01 };

const formatChannels: Record<"rgb" | "hsl", Channel[]> = {
	rgb: [
		{ label: "R", name: "Red", max: 255, step: 1 },
		{ label: "G", name: "Green", max: 255, step: 1 },
		{ label: "B", name: "Blue", max: 255, step: 1 },
		alphaChannel,
	],
	hsl: [
		{ label: "H", name: "Hue", max: 360, step: 1 },
		{ label: "S", name: "Saturation", max: 100, step: 1 },
		{ label: "L", name: "Lightness", max: 100, step: 1 },
		alphaChannel,
	],
};

function toHsva(color: ColorInstance): Hsva {
	const { h = 0, s = 0, v = 0 } = color.hsv().object();
	return { h, s: s / 100, v: v / 100, a: color.alpha() };
}

function clamp(value: number, min = 0, max = 1): number {
	return Math.min(max, Math.max(min, value));
}

function setSliderAria(
	el: HTMLElement,
	now: number,
	max: number,
	text: string,
) {
	el.setAttrs({
		"aria-valuemin": "0",
		"aria-valuemax": String(max),
		"aria-valuenow": String(now),
		"aria-valuetext": text,
	});
}

function onDrag(el: HTMLElement, onMove: (x: number, y: number) => void) {
	const move = (e: PointerEvent) => {
		const rect = el.getBoundingClientRect();
		onMove(
			clamp((e.clientX - rect.left) / rect.width),
			clamp((e.clientY - rect.top) / rect.height),
		);
	};
	el.addEventListener("pointerdown", (e) => {
		if (e.button !== 0) return;
		e.preventDefault();
		el.focus();
		el.setPointerCapture(e.pointerId);
		move(e);
	});
	el.addEventListener("pointermove", (e) => {
		if (el.hasPointerCapture(e.pointerId)) move(e);
	});
}

function onArrowKeys(
	el: HTMLElement,
	onStep: (dx: number, dy: number) => void,
) {
	el.addEventListener("keydown", (e) => {
		const step = e.shiftKey ? 10 : 1;
		const delta = {
			ArrowLeft: [-step, 0],
			ArrowRight: [step, 0],
			ArrowUp: [0, -step],
			ArrowDown: [0, step],
		}[e.key];
		if (!delta) return;
		e.preventDefault();
		onStep(delta[0]!, delta[1]!);
	});
}
