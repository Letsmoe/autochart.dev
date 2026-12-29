import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { publishLevel } from '../support/publishing';

test('the filter for levels made by hand lives in the address', async ({ page }) => {
	const run = Date.now().toString(36);
	const title = `Hand Made ${run}`;
	await joinAndConfirm(page, 'Hand Maker', `hand-${run}@example.org`);
	await publishLevel(page, title);

	await page.goto(`/browse?q=${run}`);
	await page.getByRole('button', { name: /^Filters/ }).click();
	await page.getByLabel('Made by hand').check();
	await page.getByRole('button', { name: 'Search' }).click();

	await expect(page).toHaveURL(/handmade=1/);
	await expect(page.getByRole('list', { name: 'Levels' })).toContainText(title);
	await expect(page.getByLabel('Made by hand')).toBeChecked();
});

test('finished or unfinished is a filter that lives in the address', async ({ page }) => {
	await page.goto('/browse');
	await page.getByRole('button', { name: /^Filters/ }).click();
	await expect(page.getByLabel('State')).toHaveValue('');
	await page.getByLabel('State').selectOption('unfinished');
	await page.getByRole('button', { name: 'Search' }).click();

	await expect(page).toHaveURL(/state=unfinished/);
	await expect(page.getByLabel('State')).toHaveValue('unfinished');
	await expect(page.getByLabel('Made by hand')).toHaveCount(0);

	await page.getByLabel('State').selectOption('');
	await page.getByRole('button', { name: 'Search' }).click();
	await expect(page).not.toHaveURL(/state=unfinished/);
	await expect(page.getByLabel('Made by hand')).toHaveCount(1);
});

test('old links to the unfinished levels still lead there', async ({ page }) => {
	await page.goto('/browse/unfinished?page=2');

	await expect(page).toHaveURL(/\/browse\?page=2&state=unfinished$/);
	await expect(page.getByLabel('State')).toHaveValue('unfinished');
});
