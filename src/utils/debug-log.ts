/**
 * TEMPORARY: keyboard/focus logging for
 * https://github.com/Zachatoo/obsidian-css-editor/issues/99
 * Not intended to be merged into main.
 */
import {
	type App,
	apiVersion,
	Notice,
	Platform,
	type Plugin,
	type Scope,
} from "obsidian";

const MAX_LINES = 1000;
const lines: string[] = [];
let panelEl: HTMLElement | null = null;
let switcherScope: Scope | null = null;

/** Track the quick switcher's scope, to log whether it's the active one. */
export function setSwitcherScope(scope: Scope | null) {
	switcherScope = scope;
}

/** Whether keys are currently being sent to the quick switcher's scope. */
function isSwitcherScopeActive(app: App): string {
	if (!switcherScope) return "n/a";
	const keymap = app.keymap as unknown as {
		getWindowStack?: (win: Window) => { scope?: Scope } | undefined;
	};
	const stack = keymap.getWindowStack?.(activeWindow);
	return stack ? String(stack.scope === switcherScope) : "unknown";
}

export function debugLog(message: string) {
	const time = new Date().toISOString().slice(11, 23);
	lines.push(`${time} ${message}`);
	if (lines.length > MAX_LINES) lines.shift();
	renderPanel();
}

function renderPanel() {
	if (!panelEl) return;
	panelEl.setText(lines.slice(-8).join("\n"));
	panelEl.scrollTop = panelEl.scrollHeight;
}

function describeEl(target: EventTarget | null): string {
	if (!target) return "null";
	if (!(target instanceof Element)) return target.constructor.name;
	const classes = Array.from(target.classList).join(".");
	return target.tagName.toLowerCase() + (classes ? `.${classes}` : "");
}

/**
 * Which modal the event happened in, or null if none is open.
 * Checks the target first, since a handled key may have closed its modal.
 */
function getContext(target: EventTarget | null): string | null {
	if (target instanceof Element) {
		if (target.closest(".css-editor-quick-switcher-modal"))
			return "css-switcher";
		if (target.closest(".prompt")) return "other-prompt";
		if (target.closest(".modal")) return "other-modal";
	}
	const doc = activeDocument;
	if (doc.querySelector(".css-editor-quick-switcher-modal"))
		return "css-switcher";
	if (doc.querySelector(".prompt")) return "other-prompt";
	if (doc.querySelector(".modal")) return "other-modal";
	return null;
}

/** Hide typed text, but not control characters such as a raw tab. */
function describeKey(evt: KeyboardEvent): string {
	const isTyping = /^[^\p{C}]$/u.test(evt.key);
	const key = isTyping ? "<char>" : JSON.stringify(evt.key);
	const code = isTyping ? "" : ` code=${evt.code} keyCode=${evt.keyCode}`;
	const modifiers = [
		evt.metaKey && "meta",
		evt.ctrlKey && "ctrl",
		evt.altKey && "alt",
		evt.shiftKey && "shift",
	]
		.filter(Boolean)
		.join("+");
	return `key=${key}${code} mods=${modifiers || "none"}`;
}

export function logEnvironment(pluginVersion: string) {
	const { hasPhysicalKeyboard, osVersion, build } = Platform as unknown as {
		hasPhysicalKeyboard?: boolean;
		osVersion?: string;
		build?: string;
	};
	debugLog(
		`ENV plugin=${pluginVersion} obsidian=${apiVersion} build=${build} ` +
			`isIosApp=${Platform.isIosApp} isMacOS=${Platform.isMacOS} ` +
			`isTablet=${Platform.isTablet} isPhone=${Platform.isPhone} ` +
			`hasPhysicalKeyboard=${hasPhysicalKeyboard} osVersion=${osVersion}`,
	);
}

export function logFocusState(label: string) {
	debugLog(
		`${label} active=${describeEl(activeDocument.activeElement)} ` +
			`docHasFocus=${activeDocument.hasFocus()} ` +
			`sameWindow=${activeWindow === window}`,
	);
}

/**
 * Obsidian's own keydown listener is on window (capture) and was added first,
 * so by the time ours runs `defaultPrevented` tells us if a scope handled it.
 */
export function registerDebugListeners(plugin: Plugin) {
	const onKey = (evt: KeyboardEvent) => {
		const context = getContext(evt.target);
		if (!context) return;
		debugLog(
			`${evt.type} [${context}] ${describeKey(evt)} ` +
				`handled=${evt.defaultPrevented} composing=${evt.isComposing} ` +
				`target=${describeEl(evt.target)} ` +
				`switcherScopeActive=${isSwitcherScopeActive(plugin.app)}`,
		);
	};
	const onFocus = (evt: FocusEvent) => {
		const context = getContext(evt.target);
		if (!context) return;
		debugLog(
			`${evt.type} [${context}] target=${describeEl(evt.target)} ` +
				`related=${describeEl(evt.relatedTarget)}`,
		);
	};
	const options = { capture: true };
	plugin.registerDomEvent(window, "keydown", onKey, options);
	plugin.registerDomEvent(window, "keyup", onKey, options);
	plugin.registerDomEvent(window, "focusin", onFocus, options);
	plugin.registerDomEvent(window, "focusout", onFocus, options);
	plugin.registerDomEvent(
		window,
		"beforeinput",
		(evt: InputEvent) => {
			const context = getContext(evt.target);
			if (context) debugLog(`beforeinput [${context}] ${evt.inputType}`);
		},
		options,
	);
	// The app itself losing focus, as opposed to an element in it
	const onWindowFocus = (evt: FocusEvent) => {
		if (evt.target === window && getContext(null))
			debugLog(`window ${evt.type}`);
	};
	plugin.registerDomEvent(window, "focus", onWindowFocus);
	plugin.registerDomEvent(window, "blur", onWindowFocus);
	plugin.registerDomEvent(window, "error", (evt) => {
		if (getContext(null)) debugLog(`ERROR ${evt.message}`);
	});
	plugin.registerDomEvent(window, "unhandledrejection", (evt) => {
		if (getContext(null)) debugLog(`REJECTION ${String(evt.reason)}`);
	});
}

/** Show the end of the log in the modal, with a button to copy all of it. */
export function createDebugPanel(parentEl: HTMLElement) {
	const containerEl = parentEl.createDiv("css-editor-debug");
	const buttonEl = containerEl.createEl("button", { text: "Copy debug log" });
	// Don't let the debug UI affect focus, that's what is being investigated
	buttonEl.tabIndex = -1;
	buttonEl.addEventListener("mousedown", (evt) => evt.preventDefault());
	buttonEl.addEventListener("click", () => {
		navigator.clipboard.writeText(lines.join("\n")).then(
			() => new Notice("Debug log copied."),
			(err) => {
				new Notice(`Failed to copy debug log: ${String(err)}`);
				// Show all of it instead, so it can be selected manually
				panelEl?.setText(lines.join("\n"));
			},
		);
	});
	panelEl = containerEl.createEl("pre");
	renderPanel();
}

export function removeDebugPanel() {
	panelEl = null;
}
