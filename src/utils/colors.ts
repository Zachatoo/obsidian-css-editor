import Color, { type ColorInstance } from "color";
import { EditorState } from "@codemirror/state";
import { syntaxTree } from "@codemirror/language";
import { inlineCssLanguage } from "src/codemirror-extensions/inline-css";

interface ColorMatch {
	from: number;
	to: number;
	color: string;
	/** Uses var(), so it can be previewed but not edited */
	readonly: boolean;
}

export function findColorValues(state: EditorState): ColorMatch[] {
	const matches: ColorMatch[] = [];
	const tree = syntaxTree(state);
	const doc = state.doc;

	tree.cursor().iterate((nodeRef) => {
		const { node } = nodeRef;
		const nodeText = doc.sliceString(node.from, node.to);

		if (isColorValue(node.name, nodeText)) {
			matches.push({
				from: node.from,
				to: node.to,
				color: nodeText,
				readonly: usesVariable(nodeText),
			});
			return false;
		} else if (node.name === "Comment") {
			const commentMatches = findColorsInComment(nodeText, node.from);
			matches.push(...commentMatches);
		}
		return true;
	});

	return matches.sort((a, b) => a.from - b.from);
}

export type ColorFormat = "hex" | "rgb" | "hsl";

export const colorFormats: Record<ColorFormat, string> = {
	hex: "HEX",
	rgb: "RGB",
	hsl: "HSL",
};

export function getColorFormat(color: string): ColorFormat {
	if (color.startsWith("#") || isValidColorName(color)) return "hex";
	try {
		const { model } = Color(color).toJSON();
		return model === "rgb" || model === "hsl" ? model : "hex";
	} catch {
		return "hex";
	}
}

export function isColorFormat(value: string): value is ColorFormat {
	return value in colorFormats;
}

export function formatColor(color: ColorInstance, format: ColorFormat): string {
	switch (format) {
		case "rgb":
			return roundAlpha(color).rgb().string();
		case "hsl":
			return roundAlpha(color).hsl().round().string();
		case "hex":
			return (
				color.alpha() < 1 ? color.hexa() : color.hex()
			).toLowerCase();
	}
}

function roundAlpha(color: ColorInstance): ColorInstance {
	return color.alpha(Math.round(color.alpha() * 100) / 100);
}

function isColorValue(nodeName: string, nodeText: string): boolean {
	switch (nodeName) {
		case "ColorLiteral":
			// For hex colors like #ffffff
			return true;

		case "ValueName":
			// For named colors like 'red', 'blue', etc.
			return isValidColorName(nodeText);

		case "CallExpression":
			// For function calls like rgb(), hsl(), var(), etc.
			return /^(rgb|rgba|hsl|hsla|hwb|var)\s*\(/.test(nodeText);

		default:
			return false;
	}
}

function usesVariable(text: string): boolean {
	return /\bvar\s*\(/.test(text);
}

const validColorNames = new Set([
	"aliceblue",
	"antiquewhite",
	"aqua",
	"aquamarine",
	"azure",
	"beige",
	"bisque",
	"black",
	"blanchedalmond",
	"blue",
	"blueviolet",
	"brown",
	"burlywood",
	"cadetblue",
	"chartreuse",
	"chocolate",
	"coral",
	"cornflowerblue",
	"cornsilk",
	"crimson",
	"cyan",
	"darkblue",
	"darkcyan",
	"darkgoldenrod",
	"darkgray",
	"darkgreen",
	"darkgrey",
	"darkkhaki",
	"darkmagenta",
	"darkolivegreen",
	"darkorange",
	"darkorchid",
	"darkred",
	"darksalmon",
	"darkseagreen",
	"darkslateblue",
	"darkslategray",
	"darkslategrey",
	"darkturquoise",
	"darkviolet",
	"deeppink",
	"deepskyblue",
	"dimgray",
	"dimgrey",
	"dodgerblue",
	"firebrick",
	"floralwhite",
	"forestgreen",
	"fuchsia",
	"gainsboro",
	"ghostwhite",
	"gold",
	"goldenrod",
	"gray",
	"green",
	"greenyellow",
	"grey",
	"honeydew",
	"hotpink",
	"indianred",
	"indigo",
	"ivory",
	"khaki",
	"lavender",
	"lavenderblush",
	"lawngreen",
	"lemonchiffon",
	"lightblue",
	"lightcoral",
	"lightcyan",
	"lightgoldenrodyellow",
	"lightgray",
	"lightgreen",
	"lightgrey",
	"lightpink",
	"lightsalmon",
	"lightseagreen",
	"lightskyblue",
	"lightslategray",
	"lightslategrey",
	"lightsteelblue",
	"lightyellow",
	"lime",
	"limegreen",
	"linen",
	"magenta",
	"maroon",
	"mediumaquamarine",
	"mediumblue",
	"mediumorchid",
	"mediumpurple",
	"mediumseagreen",
	"mediumslateblue",
	"mediumspringgreen",
	"mediumturquoise",
	"mediumvioletred",
	"midnightblue",
	"mintcream",
	"mistyrose",
	"moccasin",
	"navajowhite",
	"navy",
	"oldlace",
	"olive",
	"olivedrab",
	"orange",
	"orangered",
	"orchid",
	"palegoldenrod",
	"palegreen",
	"paleturquoise",
	"palevioletred",
	"papayawhip",
	"peachpuff",
	"peru",
	"pink",
	"plum",
	"powderblue",
	"purple",
	"rebeccapurple",
	"red",
	"rosybrown",
	"royalblue",
	"saddlebrown",
	"salmon",
	"sandybrown",
	"seagreen",
	"seashell",
	"sienna",
	"silver",
	"skyblue",
	"slateblue",
	"slategray",
	"slategrey",
	"snow",
	"springgreen",
	"steelblue",
	"tan",
	"teal",
	"thistle",
	"tomato",
	"turquoise",
	"violet",
	"wheat",
	"white",
	"whitesmoke",
	"yellow",
	"yellowgreen",
]);

function isValidColorName(name: string): boolean {
	return validColorNames.has(name.toLowerCase());
}

function findColorsInComment(
	commentText: string,
	commentStart: number,
): ColorMatch[] {
	const matches: ColorMatch[] = [];

	// Find the actual content by removing comment delimiters
	const withoutDelimiters = commentText.replace(/^\/\*|\*\/$/g, "");
	const content = withoutDelimiters.trim();

	if (!content) {
		return matches;
	}

	// Calculate the offset caused by removing /* and any leading whitespace
	const leadingWhitespaceMatch = withoutDelimiters.match(/^(\s*)/);
	const leadingWhitespaceLength = leadingWhitespaceMatch
		? (leadingWhitespaceMatch[1]?.length ?? 0)
		: 0;
	const totalOffset = 2 + leadingWhitespaceLength; // 2 for "/*" + leading whitespace

	try {
		const commentState = EditorState.create({
			doc: content,
			extensions: [inlineCssLanguage],
		});

		const commentTree = syntaxTree(commentState);
		const commentDoc = commentState.doc;

		commentTree.cursor().iterate((nodeRef) => {
			const { node } = nodeRef;
			const nodeText = commentDoc.sliceString(node.from, node.to);

			if (isColorValue(node.name, nodeText)) {
				// Calculate the absolute position within the original document
				const absoluteStart = commentStart + node.from + totalOffset;
				const absoluteEnd = commentStart + node.to + totalOffset;

				matches.push({
					from: absoluteStart,
					to: absoluteEnd,
					color: nodeText,
					readonly: usesVariable(nodeText),
				});
				return false;
			}
			return true;
		});
	} catch (error) {
		console.warn(
			"Failed to parse comment as CSS, skipping color detection:",
			error,
		);
	}

	return matches;
}
