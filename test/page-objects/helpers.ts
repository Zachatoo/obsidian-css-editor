import type { ChainablePromiseElement } from "webdriverio";

/**
 * Wait until an element has stopped moving.
 *
 * On phone-sized layouts Obsidian presents modals and menus as bottom sheets
 * that slide in with a JS spring animation (not CSS or Web Animations, so
 * there's nothing to await directly). Clicking mid-animation computes the
 * target's coordinates and then dispatches the click there after the sheet
 * has moved, landing on a different element (e.g. "Save" instead of "Cancel").
 *
 * The element must hold still for several consecutive frames, not just two:
 * on a slow machine the animation can start a few frames after the element
 * is displayed, and a short check would pass before it has begun.
 */
export async function waitForStable(
	el: ChainablePromiseElement,
	timeout = 5000,
	stableFrames = 6,
) {
	await el.waitForDisplayed({ timeout });
	const element = await el.getElement();
	await browser.waitUntil(
		() =>
			browser.execute(
				async (target: HTMLElement, frames: number) => {
					const nextFrame = () =>
						new Promise((resolve) =>
							window.requestAnimationFrame(resolve),
						);
					const rectOf = () => {
						const { top, left, width, height } =
							target.getBoundingClientRect();
						return `${top},${left},${width},${height}`;
					};
					const initial = rectOf();
					for (let i = 0; i < frames; i++) {
						await nextFrame();
						if (rectOf() !== initial) return false;
					}
					return true;
				},
				element as unknown as HTMLElement,
				stableFrames,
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
