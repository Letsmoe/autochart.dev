/**
 * The `test` of the Playwright tests. Pages skip WebGL drawing, which the processor would otherwise do
 * on machines without a graphics card. A test with `@draws3d` in its title draws as visitors see it.
 */
import { test as base, type BrowserContext, type BrowserContextOptions } from '@playwright/test';

type NewContext = (options?: BrowserContextOptions) => Promise<BrowserContext>;

/**
 * Runs in the page. Only the calls that fill pixels do nothing: the site's own code still runs each frame,
 * so that cameras, raycasting and playback behave as usual.
 */
function ignoreWebGlDrawing(): void {
	const drawingCalls = [
		'blitFramebuffer',
		'clear',
		'drawArrays',
		'drawArraysInstanced',
		'drawElements',
		'drawElementsInstanced',
		'drawRangeElements',
		'generateMipmap'
	] as const;
	for (const name of drawingCalls) {
		WebGL2RenderingContext.prototype[name] = () => {};
	}
}

/**
 * Runs in the page. Without a graphics card, frames at the usual rate leave the page little time for
 * anything else, even without drawing.
 */
function capFrameRate(millisecondsApart: number): void {
	const requestFrame = window.requestAnimationFrame.bind(window);
	const cancelFrame = window.cancelAnimationFrame.bind(window);
	const cancellers = new Map<number, () => void>();
	window.requestAnimationFrame = (callback) => {
		let frame = 0;
		const timer = window.setTimeout(() => {
			frame = requestFrame((time) => {
				cancellers.delete(timer);
				callback(time);
			});
		}, millisecondsApart);
		cancellers.set(timer, () => {
			window.clearTimeout(timer);
			cancelFrame(frame);
		});
		return timer;
	};
	window.cancelAnimationFrame = (timer) => {
		cancellers.get(timer)?.();
		cancellers.delete(timer);
	};
}

async function prepare(context: BrowserContext, tags: string[]): Promise<void> {
	if (tags.includes('@draws3d')) return;
	await context.addInitScript(ignoreWebGlDrawing);
	await context.addInitScript(capFrameRate, 100);
}

export const test = base.extend<{ newContext: NewContext }>({
	context: async ({ context }, use, testInfo) => {
		await prepare(context, testInfo.tags);
		await use(context);
	},
	/** For tests with several visitors. The contexts close with the test. */
	newContext: async ({ browser }, use, testInfo) => {
		const contexts: BrowserContext[] = [];
		await use(async (options) => {
			const context = await browser.newContext(options);
			contexts.push(context);
			await prepare(context, testInfo.tags);
			return context;
		});
		await Promise.all(contexts.map((context) => context.close()));
	}
});

export { expect } from '@playwright/test';
