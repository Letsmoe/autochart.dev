/** Publishing through the site's page, for Playwright tests. */
import { expect, type Page } from '@playwright/test';
import { createLevelUpload } from './levelFixture';

/** Publishes a made-up level for everyone and resolves to the path of its page. */
export async function publishLevel(
	page: Page,
	title: string,
	tags = '',
	upload = createLevelUpload({ songName: title })
): Promise<string> {
	await page.goto('/publish');
	await page.getByLabel('Level file').setInputFiles({
		name: 'level.zip',
		mimeType: 'application/zip',
		buffer: Buffer.from(upload)
	});
	await expect(page.getByRole('region', { name: 'Level preview' })).toBeVisible();
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Tags').fill(tags);
	await page.getByLabel('Visibility').selectOption('public');
	await page.getByLabel('Why you may share the song').selectOption('ccBy4');
	await page.getByLabel('Link to the song').fill('https://songs.example.org/one');
	await page.getByLabel('I made the charts and may share this song').check();
	await page.getByRole('button', { name: 'Publish' }).click();
	await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
	return new URL(page.url()).pathname;
}
