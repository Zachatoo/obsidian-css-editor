import {
	EditorView,
	Decoration,
	DecorationSet,
	ViewPlugin,
	ViewUpdate,
	WidgetType,
} from "@codemirror/view";
import { Annotation, Range, StateEffect } from "@codemirror/state";
import { EventRef, setTooltip } from "obsidian";
import {
	closeColorPopover,
	ColorComponent,
	type ColorPickerOwner,
} from "src/components/ColorComponent";
import { findColorValues } from "src/utils/colors";
import { resolveCssColor } from "src/utils/resolve-css-color";

const colorPickerChange = Annotation.define<boolean>();
const refreshColors = StateEffect.define<null>();

class ColorPreviewWidget extends WidgetType {
	constructor(
		private expression: string,
		private color: string,
	) {
		super();
	}

	eq(other: ColorPreviewWidget): boolean {
		return (
			this.expression === other.expression && this.color === other.color
		);
	}

	toDOM(): HTMLElement {
		const wrapper = createSpan({ cls: "css-editor-color-picker-wrapper" });
		const swatch = wrapper.createSpan({
			cls: ["css-editor-color-swatch", "is-readonly"],
		});
		swatch.setCssProps({ "--swatch-color": this.color });
		setTooltip(swatch, `${this.expression}\n${this.color}`);
		return wrapper;
	}
}

class ColorPickerWidget extends WidgetType {
	constructor(
		private color: string,
		private from: number,
		private to: number,
		private view: EditorView,
		private owner: ColorPickerOwner,
	) {
		super();
	}

	eq(other: ColorPickerWidget): boolean {
		return (
			this.color === other.color &&
			this.from === other.from &&
			this.to === other.to
		);
	}

	toDOM(): HTMLElement {
		const wrapper = createSpan();
		wrapper.className = "css-editor-color-picker-wrapper";

		// The popover outlives this widget, so track the color's current text
		const from = this.from;
		let currentText = this.color;

		new ColorComponent(wrapper, this.owner)
			.setValue(this.color)
			.onChange((insert) => {
				if (insert === currentText) return;
				this.view.dispatch({
					changes: { from, to: from + currentText.length, insert },
					annotations: colorPickerChange.of(true),
				});
				currentText = insert;
			})
			.onDismiss(() => {
				this.view.focus();
				this.view.dispatch({
					selection: { anchor: from + currentText.length },
				});
			});

		return wrapper;
	}
}

export const colorPickerPlugin = (owner: ColorPickerOwner) =>
	ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			private resolvedColors = new Map<string, string | null>();
			private cssChangeRef: EventRef;

			constructor(view: EditorView) {
				// Theme, light/dark mode or enabled snippets changed
				this.cssChangeRef = owner.app.workspace.on("css-change", () => {
					view.dispatch({ effects: refreshColors.of(null) });
				});
				this.decorations = this.buildDecorations(view);
			}

			update(update: ViewUpdate) {
				// The popover's positions are only valid for its own changes
				if (
					update.docChanged &&
					!update.transactions.some((tr) =>
						tr.annotation(colorPickerChange),
					)
				) {
					closeColorPopover(owner);
				}
				const refresh = update.transactions.some((tr) =>
					tr.effects.some((effect) => effect.is(refreshColors)),
				);
				if (refresh) this.resolvedColors.clear();
				if (update.docChanged || update.viewportChanged || refresh) {
					this.decorations = this.buildDecorations(update.view);
				}
			}

			resolveColor(expression: string, view: EditorView): string | null {
				let color = this.resolvedColors.get(expression);
				if (color === undefined) {
					color = resolveCssColor(expression, view.dom.doc.body);
					this.resolvedColors.set(expression, color);
				}
				return color;
			}

			buildDecorations(view: EditorView): DecorationSet {
				const builder = new Array<Range<Decoration>>();
				const doc = view.state.doc;

				if (!doc || doc.length === 0) {
					return Decoration.set([]);
				}

				const colorMatches = findColorValues(view.state);

				for (const match of colorMatches) {
					if (
						match.from < 0 ||
						match.to > doc.length ||
						match.from >= match.to
					) {
						continue;
					}

					const line = doc.lineAt(match.from);
					if (
						view.viewport.from <= line.to &&
						line.from <= view.viewport.to
					) {
						let widget: WidgetType;
						if (match.readonly) {
							const color = this.resolveColor(match.color, view);
							if (!color) continue;
							widget = new ColorPreviewWidget(match.color, color);
						} else {
							widget = new ColorPickerWidget(
								match.color,
								match.from,
								match.to,
								view,
								owner,
							);
						}
						builder.push(
							Decoration.widget({ widget, side: 1 }).range(
								match.to,
							),
						);
					}
				}

				return Decoration.set(builder);
			}

			destroy() {
				owner.app.workspace.offref(this.cssChangeRef);
				this.decorations = Decoration.set([]);
			}
		},
		{
			decorations: (v) => v.decorations,
		},
	);
