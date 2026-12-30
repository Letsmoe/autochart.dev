import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';

const phone = { width: 390, height: 844 };

test('keeps the links of a phone in a menu', async ({ page }) => {
	const name = `Menu ${Date.now().toString(36)}`;
	await joinAndConfirm(page, name, `menu-${Date.now().toString(36)}@example.org`);
	await page.setViewportSize(phone);
	await page.goto('/browse');
	const button = page.getByRole('button', { name: 'Menu', exact: true });
	const menu = page.getByRole('navigation', { name: 'Main' });
	await expect(menu).toBeHidden();
	await expect(page.getByRole('button', { name: /^Notifications/ })).toBeVisible();

	await test.step('it opens with the focus inside, and Escape gives it back', async () => {
		await expect(button).toHaveAttribute('aria-expanded', 'false');
		await button.click();
		await expect(button).toHaveAttribute('aria-expanded', 'true');
		await expect(button).toHaveAttribute('aria-controls', String(await menu.getAttribute('id')));
		await expect(menu.getByRole('link', { name: 'Browse' })).toBeFocused();
		for (const linkName of ['Playlists', name, 'Settings']) {
			const link = menu.getByRole('link', { name: linkName });
			expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
		}
		const signOut = menu.getByRole('button', { name: 'Sign out' });
		expect((await signOut.boundingBox())?.height).toBeGreaterThanOrEqual(44);
		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
		await expect(button).toBeFocused();
	});

	await test.step('a press outside closes it', async () => {
		await button.click();
		await page.mouse.click(20, 700);
		await expect(menu).toBeHidden();
		await expect(button).toBeFocused();
	});

	await test.step('choosing a link closes it', async () => {
		await button.click();
		await menu.getByRole('link', { name: 'Rankings' }).click();
		await expect(page).toHaveURL(/\/rankings$/);
		await expect(menu).toBeHidden();
	});

	await test.step('a wide window has all links in the header', async () => {
		await page.setViewportSize({ width: 1280, height: 720 });
		await expect(button).toBeHidden();
		await expect(menu.getByRole('link', { name: 'Browse' })).toBeVisible();
		await expect(menu.getByRole('link', { name: 'Settings' })).toBeHidden();
	});
});

test('leads to the mod and fits into the narrowest window without a menu', async ({ page }) => {
	await page.setViewportSize({ width: 832, height: 720 });
	await page.goto('/browse');
	const menu = page.getByRole('navigation', { name: 'Main' });
	await expect(menu.getByRole('link', { name: 'Join' })).toBeInViewport({ ratio: 1 });
	await menu.getByRole('link', { name: 'Get the mod' }).click();
	await expect(page.getByRole('heading', { name: 'Get the mod' })).toBeVisible();
	for (const version of ['Quest', 'PC']) {
		const section = page.getByRole('region', { name: `AutoChart for ${version}` });
		await expect(section.getByRole('link', { name: 'Download' })).toBeVisible();
	}
});
