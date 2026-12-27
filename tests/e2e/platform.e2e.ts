import { expect, test } from '../support/browserTest';

test('isolates the editor from other origins and keeps other pages open to the bot check', async ({
	request
}) => {
	const editor = await request.get('/editor');
	expect(editor.headers()['cross-origin-opener-policy']).toBe('same-origin');
	expect(editor.headers()['cross-origin-embedder-policy']).toBe('require-corp');

	const start = await request.get('/');
	expect(start.headers()['cross-origin-embedder-policy']).toBeUndefined();
	expect(start.headers()['x-content-type-options']).toBe('nosniff');
	expect(start.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
});

test('refuses uploads from visitors who are not signed in', async ({ request, baseURL }) => {
	const response = await request.post('/api/levels', {
		headers: { origin: String(baseURL) },
		multipart: { title: 'x' }
	});

	expect(response.status()).toBe(401);
	expect(await response.json()).toEqual({ message: 'Sign in first.' });
});

test('has no page for a level that does not exist', async ({ page }) => {
	const response = await page.goto('/levels/doesnotexist');

	expect(response?.status()).toBe(404);
});

test('scrolls a long text in its panel, and starts the next page at the top', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await page.goto('/legal/privacy');
	const text = page.getByRole('article');
	const scrolled = () => text.evaluate((element) => element.scrollTop);
	await page.getByRole('navigation', { name: 'On this page' }).getByRole('link').last().click();
	await expect.poll(scrolled).toBeGreaterThan(200);

	await page
		.getByRole('navigation', { name: 'Legal pages' })
		.getByRole('link', { name: 'Terms of use' })
		.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Terms of use' })).toBeVisible();
	await expect.poll(scrolled).toBe(0);

	await page.goBack();
	await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
	await expect.poll(scrolled).toBeGreaterThan(200);
});

test('fits a phone screen', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	for (const path of ['/', '/browse', '/sign-up', '/sign-in', '/legal/privacy']) {
		await page.goto(path);
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth
		);
		expect(overflow, path).toBeLessThanOrEqual(0);
	}
});
