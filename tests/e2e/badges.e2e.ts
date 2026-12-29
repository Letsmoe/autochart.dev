import { expect, test } from '../support/browserTest';
import { joinAndConfirm } from '../support/browserAccounts';
import { createLevelUpload } from '../support/levelFixture';
import { publishLevel } from '../support/publishing';

test('earn a badge for a level, be told once, and hide it from others', async ({
	page,
	newContext
}, testInfo) => {
	// Badges are given by a job that runs once a minute
	test.setTimeout(180_000);
	const email = `badges-${testInfo.testId}-${Date.now()}@example.org`;
	await joinAndConfirm(page, 'Badge Maker', email);
	const upload = createLevelUpload({ songName: 'Badge Song', noteCount: 120 });
	await publishLevel(page, 'Badge Song', '', upload);

	const moment = page.getByRole('status', { name: 'New badges' });
	await expect(async () => {
		await page.goto('/browse');
		await expect(moment).toBeVisible({ timeout: 3000 });
	}).toPass({ timeout: 100_000 });
	await expect(moment.getByText('First level', { exact: true })).toBeVisible();
	await moment.getByRole('link', { name: 'Your profile' }).click();

	const shelf = page.getByRole('region', { name: 'Badges' });
	await expect(shelf.getByRole('listitem', { name: /^First level, earned/ })).toBeVisible();
	await expect(shelf.getByRole('listitem', { name: /^Sharp, not earned yet/ })).toBeVisible();
	await expect(moment).toBeHidden();
	const profile = page.url();
	const other = await (await newContext()).newPage();
	await other.goto(profile);
	await expect(other.getByRole('region', { name: 'Badges' })).toBeVisible();

	await shelf.getByRole('button', { name: 'Hide from others' }).click();
	await expect(shelf.getByText('Only you see these.')).toBeVisible();
	await other.reload();
	await expect(other.getByRole('heading', { name: 'Badge Maker' })).toBeVisible();
	await expect(other.getByRole('region', { name: 'Badges' })).toBeHidden();
});
