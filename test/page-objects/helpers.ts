import type { ChainablePromiseElement } from "webdriverio";

/**
 * Wait until an element has stopped moving.
 *
 * On phone-sized layouts Obsidian presents modals and menus as bottom sheets
 * that slide in with a JS spring animation (not CSS or Web Animations, so
 * there's nothing to await directly). Clicking mid-animation computes the
 * target's coordinates and then dispatches the click there after the sheet
 * has moved, landing on a different element (e.g. "Save" instead of "Cancel").
 */
export async function waitForStable(
	el: ChainablePromiseElement,
	timeout = 5000,
) {
	await el.waitForDisplayed({ timeout });
	const element = await el.getElement();
	await browser.waitUntil(
		() =>
			browser.execute(
				async (target: HTMLElement) => {
					const nextFrame = () =>
						new Promise((resolve) =>
							window.requestAnimationFrame(resolve),
						);
					const before = target.getBoundingClientRect();
					await nextFrame();
					await nextFrame();
					const after = target.getBoundingClientRect();
					return (
						before.top === after.top &&
						before.left === after.left &&
						before.width === after.width &&
						before.height === after.height
					);
				},
				element as unknown as HTMLElement,
			),
		{ timeout, timeoutMsg: `element still moving after ${timeout}ms` },
	);
}

/** Click an element once it is clickable and no longer animating. */
export async function clickWhenStable(el: ChainablePromiseElement) {
	await el.waitForClickable();
	await waitForStable(el);
	await el.click();
}
