import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';

test('the checkbox works by its label and by keyboard, and sends its value', async ({ page }) => {
	const run = Date.now().toString(36);
	await joinAndConfirm(page, `Ticks ${run}`, `ticks-${run}@example.org`);
	await page.goto('/settings');
	const box = page.getByRole('checkbox', { name: 'Feature me on the start page' });
	const save = page.getByRole('button', { name: 'Save choice' });
	const halves = box.locator('..').locator('.half');
	await expect(box).toBeChecked();
	await expect(halves).toHaveCount(0);

	await test.step('the label', async () => {
		await page.getByText('Feature me on the start page').click();
		await expect(box).not.toBeChecked();
	});

	await test.step('the keyboard, with never more than one pair of halves', async () => {
		await box.focus();
		for (let press = 0; press < 3; press++) await page.keyboard.press('Space');
		await expect(box).toBeChecked();
		await expect(halves).toHaveCount(2);
		await expect(halves.first()).toBeHidden();
		await page.keyboard.press('Space');
		await expect(box).not.toBeChecked();
	});

	await test.step('the form', async () => {
		await save.click();
		await expect(page.getByText('Saved.')).toBeVisible();
		await page.reload();
		await expect(box).not.toBeChecked();
		await box.check();
		await save.click();
		await expect(page.getByText('Saved.')).toBeVisible();
		await page.reload();
		await expect(box).toBeChecked();
	});
});
