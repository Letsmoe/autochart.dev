import { devices } from '@playwright/test';
import { expect, test } from '../support/browserTest';

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

test('shows a still room and a footer that scrolls with the page', async ({ page }) => {
	const requests: string[] = [];
	page.on('request', (request) => requests.push(request.url()));
	await page.goto('/', { waitUntil: 'networkidle' });
	expect(requests.some((address) => address.includes('roomPortrait'))).toBe(true);
	await expect(page.locator('canvas').first()).toBeHidden();

	const logo = page.getByRole('banner').getByRole('img', { name: 'AutoChart' });
	await expect(logo).toBeHidden();

	const imprint = page.getByRole('link', { name: 'Impressum' });
	await expect(imprint).toHaveCount(1);
	await expect(imprint).not.toBeInViewport();
	await imprint.scrollIntoViewIfNeeded();
	await expect(imprint).toBeInViewport();

	await test.step('also when the phone is turned', async () => {
		await page.setViewportSize({ width: 844, height: 390 });
		await page.reload();
		await expect(logo).toBeVisible();
		await expect(imprint).toHaveCount(1);
		await expect(imprint).not.toBeInViewport();
	});
});
