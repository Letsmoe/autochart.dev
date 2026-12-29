import type { BrowserContext, Page } from '@playwright/test';
import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { skipIntroductions } from './editing';

const songName = 'Shown Unfinished';
const remark = 'The start is hard to read';

async function joinSite(context: BrowserContext, name: string): Promise<Page> {
	await skipIntroductions(context);
	const page = await context.newPage();
	const run = Date.now().toString(36);
	await joinAndConfirm(page, name, `${name.toLowerCase()}-${run}@example.org`);
	return page;
}

test('somebody watches an unfinished level live and comments, and a mapper answers', async ({
	newContext
}) => {
	test.setTimeout(120_000);
	const owner = await joinSite(await newContext(), 'Mona');
	const guest = await joinSite(await newContext(), 'Victor');
	let link = '';

	await test.step('the owner shows the level to everybody', async () => {
		await owner.goto('/editor');
		await owner.getByLabel('Song or level zip').setInputFiles({
			name: 'level.zip',
			mimeType: 'application/zip',
			buffer: Buffer.from(createLevelUpload({ songName }))
		});
		await owner.getByRole('button', { name: 'Edit together' }).click();
		await owner.getByRole('button', { name: 'Let others watch' }).click();
		await owner.getByLabel('Who can watch').selectOption('everybody');
		await owner.getByLabel('Why you may share the song').selectOption('own');
		await owner.getByLabel('I made the charts and may share this song').check();
		await owner.getByRole('button', { name: 'Start showing it' }).click();
		link = await owner.getByLabel('Anyone with this link can watch and comment').inputValue();
		await owner.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
	});

	await test.step('a visitor without an account finds it and sees what the owner does', async () => {
		const visitor = await (await newContext()).newPage();
		await visitor.goto('/browse');
		await visitor.getByRole('button', { name: /^Filters/ }).click();
		await visitor.getByLabel('State').selectOption('unfinished');
		await visitor.getByRole('button', { name: 'Search' }).click();
		await visitor.getByRole('link', { name: songName }).click();
		await expect(visitor.getByRole('heading', { name: songName })).toBeVisible();
		await expect(owner.getByRole('button', { name: '1 watching' })).toBeVisible();
		await visitor.getByRole('button', { name: 'Follow Mona' }).click();
		await owner.getByRole('button', { name: 'Column 1, row 3: empty' }).click();
		for (let step = 0; step < 16; step += 1) await owner.keyboard.press('ArrowRight');
		await expect(owner.getByTestId('position')).toContainText('0:02 / 0:30');
		await expect(visitor.getByTestId('position')).toContainText('0:02 / 0:30');
		await visitor.keyboard.press('Home');
		await expect(visitor.getByRole('button', { name: 'Follow Mona' })).toBeVisible();
		await expect(visitor.getByTestId('position')).toContainText('0:00 / 0:30');
		await visitor.getByLabel('Comment on').fill('Hello');
		await visitor.getByRole('button', { name: 'Comment', exact: true }).click();
		await expect(visitor.getByText('Join to write comments.')).toBeVisible();
		const comments = `${new URL(link).pathname.replace('/watch/', '/api/open-levels/')}/comments`;
		const refused = await visitor.request.post(comments, { data: { text: 'Hello' } });
		expect(refused.status()).toBe(401);
		await visitor.close();
	});

	await test.step('a viewer with an account comments', async () => {
		await guest.goto(link);
		await guest.getByLabel('Comment on').fill(remark);
		await guest.getByRole('button', { name: 'Comment', exact: true }).click();
		await expect(guest.getByRole('listitem').filter({ hasText: remark })).toBeVisible();
		await expect(guest.getByRole('button', { name: 'Hide' })).toBeHidden();
	});

	await test.step('the owner answers and marks it as done, which the viewer sees at once', async () => {
		await owner.getByRole('tab', { name: 'Comments (1)' }).click();
		await expect(owner.getByText(remark)).toBeVisible();
		await owner.getByRole('button', { name: 'Reply' }).click();
		await owner.getByLabel('Your reply').fill('I moved it');
		await owner.getByRole('button', { name: 'Send' }).click();
		await expect(guest.getByText('I moved it')).toBeVisible();
		await owner.getByRole('button', { name: 'Done' }).click();
		await expect(guest.getByText('Done', { exact: true })).toBeVisible();
		await expect(owner.getByRole('tab', { name: 'Comments (0)' })).toBeVisible();
	});

	await test.step('the owner stops showing it, for the song too', async () => {
		const song = `${new URL(link).pathname.replace('/watch/', '/api/open-levels/')}/song`;
		expect((await guest.request.get(song)).status()).toBe(200);
		await owner.getByRole('button', { name: '1 watching' }).click();
		await owner.getByRole('button', { name: 'Stop showing it' }).click();
		await expect(guest.getByText('This level is not shown any more.')).toBeVisible();
		expect((await guest.request.get(song)).status()).toBe(404);
	});
});
