import { joinAndConfirm, password } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';

test('leads from signing in to the page that asked for it', async ({ page }) => {
	const email = `signs-in-${Date.now()}@example.org`;
	await joinAndConfirm(page, 'Signs in', email);
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByRole('button', { name: 'Sign out' })).toBeHidden();

	await page.goto('/my-levels');
	await expect(page).toHaveURL(/\/sign-in\?next=/);
	await page.getByLabel('Mail address').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();

	await expect(page).toHaveURL(/\/my-levels$/);
	await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
});
