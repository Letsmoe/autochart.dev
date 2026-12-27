import type { Page } from '@playwright/test';
import { readLevel, recordGenerated, writeLevel } from '../../src/lib/level/index.ts';
import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { noteCount, skipIntroductions } from './editing';

const songName = 'Half Finished';

async function dropLevel(page: Page): Promise<void> {
	const level = recordGenerated(await readLevel(createLevelUpload({ songName })));
	await page.goto('/editor');
	await page.getByLabel('Song or level zip').setInputFiles({
		name: 'level.zip',
		mimeType: 'application/zip',
		buffer: Buffer.from(await writeLevel(level))
	});
}

test('go on with a level on another device, and publish it as generated', async ({
	newContext
}) => {
	test.setTimeout(90_000);
	const run = Date.now().toString(36);
	const home = await newContext();
	await skipIntroductions(home);
	const desk = await home.newPage();
	await joinAndConfirm(desk, 'Traveller', `traveller-${run}@example.org`);

	await test.step('the account keeps what is made', async () => {
		await dropLevel(desk);
		await expect(desk.getByText('Saved in your account', { exact: true })).toBeVisible({
			timeout: 20_000
		});
		await desk.getByRole('button', { name: 'Column 1, row 3: empty' }).click();
		await expect(desk.getByText('2% by hand')).toBeVisible();
		await desk.getByRole('button', { name: 'Close' }).click();
		const unfinished = desk.getByRole('region', { name: 'Continue where you left off' });
		await expect(unfinished.getByRole('link', { name: songName })).toContainText('41 notes');
	});

	await test.step('another browser has it too, with the song', async () => {
		const away = await newContext({
			storageState: { ...(await home.storageState()), origins: [] }
		});
		await skipIntroductions(away);
		const laptop = await away.newPage();
		await laptop.goto('/editor');
		const card = laptop
			.getByRole('region', { name: 'Continue where you left off' })
			.getByRole('link', { name: songName });
		await card.click();
		expect(await noteCount(laptop)).toBe(41);
		await laptop.getByRole('button', { name: 'Column 2, row 3: empty' }).click();
		await laptop.getByRole('button', { name: 'Close' }).click();
		await expect(laptop.getByRole('link', { name: songName })).toContainText('42 notes');
		await away.close();
	});

	await test.step('the first browser goes on from there', async () => {
		await desk.goto('/editor');
		await desk.getByRole('link', { name: songName }).click();
		expect(await noteCount(desk)).toBe(42);
	});

	await test.step('publishing tells about the label and shows it', async () => {
		await desk.getByRole('button', { name: 'Publish' }).click();
		const notice = desk.getByRole('region', { name: 'How it was made' });
		await expect(notice).toContainText('This level will carry the label');
		await expect(notice).toContainText('4% edited by hand');
		await desk.getByLabel('Why you may share the song').selectOption('own');
		await desk.getByLabel('Visibility').selectOption('unlisted');
		await desk.getByLabel('I made the charts and may share this song').check();
		await desk.getByRole('button', { name: 'Publish' }).click();
		await expect(desk.getByRole('heading', { level: 1, name: songName })).toBeVisible();
		await expect(desk.getByText('AI Generated')).toBeVisible();
	});

	await test.step('it is no longer in progress', async () => {
		await desk.goto('/editor');
		await expect(desk.getByText('Nothing unfinished.')).toBeVisible();
		await expect(desk.getByRole('listitem').filter({ hasText: songName })).toContainText(
			'AI Generated'
		);
	});

	await test.step('delete one', async () => {
		await dropLevel(desk);
		await expect(desk.getByText('Saved in your account', { exact: true })).toBeVisible({
			timeout: 20_000
		});
		await desk.goto('/editor');
		await desk
			.getByRole('region', { name: 'Continue where you left off' })
			.getByRole('button', { name: `Delete ${songName}` })
			.click();
		await desk.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
		await expect(desk.getByText('Nothing unfinished.')).toBeVisible();
	});
});
