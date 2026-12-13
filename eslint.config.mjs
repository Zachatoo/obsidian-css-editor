import { defineConfig, globalIgnores } from "eslint/config";
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";
import obsidianmd from "eslint-plugin-obsidianmd";
import { configs as wdioConfigs } from "eslint-plugin-wdio";

const obsidianGlobals = {
	createEl: "readonly",
	createDiv: "readonly",
	createSpan: "readonly",
	createSvg: "readonly",
	createFragment: "readonly",
	activeDocument: "readonly",
	activeWindow: "readonly",
};

export default defineConfig([
	{
		// package.json and manifest.json are linted as JSON by obsidianmd,
		// where core JS rules throw, so keep these to JS/TS files.
		files: ["**/*.{ts,cts,mts,tsx,js,cjs,mjs,jsx}"],
		extends: [eslint.configs.recommended, tseslint.configs.recommended],
	},
	{
		languageOptions: {
			globals: {
				...globals.browser,
				...obsidianGlobals,
				...globals.mocha,
				WebdriverIO: "readonly",
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: ["eslint.config.mjs"],
				},
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	...obsidianmd.configs.recommended,
	{
		files: ["src/**/*.ts"],
		rules: {
			// Keyboard shortcut hints in tooltips, e.g. "Next\nF3"
			"obsidianmd/ui/sentence-case": [
				"warn",
				{ ignoreWords: ["F3", "Enter"] },
			],
		},
	},
	{
		files: ["test/**/*.ts", "wdio.conf.mts"],
		rules: {
			"import/no-extraneous-dependencies": "off",
			"obsidianmd/no-nodejs-modules": "off",
			"obsidianmd/rule-custom-message": "off",
		},
	},
	{
		files: ["test/**/*.ts", "wdio.conf.mts"],
		extends: [wdioConfigs["flat/recommended"]],
	},
	globalIgnores([
		"node_modules",
		"dist",
		".obsidian-cache",
		".vscode",
		"esbuild.config.mjs",
		"version-bump.mjs",
		"versions.json",
		"main.js",
		"package-lock.json",
		"data.json",
		"test/vault",
	]),
]);
