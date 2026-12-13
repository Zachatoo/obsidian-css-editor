import {
	EditorView,
	Decoration,
	DecorationSet,
	ViewPlugin,
	ViewUpdate,
	WidgetType,
} from "@codemirror/view";
import { Annotation, Range } from "@codemirror/state";
import { Component } from "obsidian";
import {
	closeColorPopover,
	ColorComponent,
} from "src/components/ColorComponent";
import { findColorValues } from "src/utils/colors";

const colorPickerChange = Annotation.define<boolean>();

class ColorPickerWidget extends WidgetType {
	constructor(
		private color: string,
		private from: number,
		private to: number,
		private view: EditorView,
		private owner: Component,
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

export const colorPickerPlugin = (owner: Component) =>
	ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;

			constructor(view: EditorView) {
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
				if (update.docChanged || update.viewportChanged) {
					this.decorations = this.buildDecorations(update.view);
				}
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
						const decoration = Decoration.widget({
							widget: new ColorPickerWidget(
								match.color,
								match.from,
								match.to,
								view,
								owner,
							),
							side: 1,
						});
						builder.push(decoration.range(match.to));
					}
				}

				return Decoration.set(builder);
			}

			destroy() {
				this.decorations = Decoration.set([]);
			}
		},
		{
			decorations: (v) => v.decorations,
		},
	);
