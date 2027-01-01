import { grantAdmin, joinAndConfirm, newestMailText } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { publishLevel } from '../support/publishing';
import { noteCount, skipIntroductions } from './editing';

test('sign up, publish, find, watch, download, edit, report and hide a level', async ({
	newContext
}) => {
	test.setTimeout(90_000);
	const run = Date.now().toString(36);
	const title = `Comet Trail ${run}`;
	const author = await (await newContext()).newPage();
	const visitor = await (await newContext()).newPage();
	const moderator = await (await newContext()).newPage();

	await test.step('sign up and confirm by mail', async () => {
		await joinAndConfirm(author, 'Author', `author-${run}@example.org`);
	});

	let levelPath = '';
	await test.step('publish', async () => {
		levelPath = await publishLevel(author, title, 'electro');
	});

	await test.step('find', async () => {
		await visitor.goto('/');
		await visitor.getByRole('navigation', { name: 'Menu' }).getByText('Browse').click();
		await visitor.getByRole('searchbox', { name: 'Search' }).fill(title);
		await visitor.getByRole('button', { name: 'Search' }).click();
		await visitor.getByRole('list', { name: 'Levels' }).getByRole('link', { name: title }).click();
		const chosen = visitor.getByRole('region', { name: 'Chosen level' });
		await expect(chosen.getByRole('heading', { name: title })).toBeVisible();
		await chosen.getByRole('link', { name: 'Open' }).click();
		await expect(visitor).toHaveURL(new RegExp(`${levelPath}$`));
		await expect(visitor.getByText('notes per second').first()).toBeVisible();
	});

	await test.step('watch, with the song of the level', async () => {
		await visitor.reload();
		await expect(visitor.getByRole('heading', { level: 1, name: title })).toBeVisible();
		await visitor.getByRole('button', { name: 'Show preview' }).click();
		const preview = visitor.getByRole('region', { name: 'Level preview' });
		await expect(preview.getByRole('button', { name: 'Pause' })).toBeAttached();
		const position = preview.getByRole('slider', { name: 'Position' });
		await expect.poll(async () => Number(await position.inputValue())).toBeGreaterThan(0.5);
	});

	await test.step('download', async () => {
		const download = visitor.waitForEvent('download');
		await visitor.getByRole('link', { name: 'Download' }).click();
		expect((await download).suggestedFilename()).toBe(`${title}.zip`);
		await visitor.reload();
		await expect(visitor.getByText('1 downloads')).toHaveCount(0);
		await expect(visitor.locator('dt:text-is("Downloads") + dd')).toHaveText('1');
	});

	await test.step('visitors are asked to join instead of being sent away', async () => {
		await visitor.getByRole('button', { name: 'Rate up' }).click();
		const invitation = visitor.getByRole('status').getByRole('link', { name: 'Sign up' });
		await expect(invitation).toHaveAttribute(
			'href',
			`/sign-up?next=${encodeURIComponent(levelPath)}`
		);
		await expect(visitor).toHaveURL(new RegExp(`${levelPath}$`));
	});

	await test.step('rate, and read it through the API for the mod', async () => {
		await joinAndConfirm(moderator, 'Moderator', `moderator-${run}@example.org`);
		await moderator.goto(levelPath);
		// The button changes before the rating is saved
		const saved = moderator.waitForResponse((response) => response.url().endsWith('/rating'));
		await moderator.getByRole('button', { name: 'Rate up' }).click();
		await expect(moderator.getByRole('button', { name: 'Rate up' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		expect((await saved).ok()).toBe(true);
		const response = await visitor.request.get(`/api/v1${levelPath}`);
		const level = (await response.json()) as { coverUrl: string };
		expect(level).toMatchObject({ title, upvotes: 1, downloads: 1 });
		const cover = await visitor.request.get(level.coverUrl);
		expect(cover.headers()['content-type']).toBe('image/jpeg');
	});

	await test.step('edit it, and publish a new version with a note', async () => {
		await skipIntroductions(author);
		await author.goto(`/editor?level=${levelPath.split('/').at(-1)}`);
		expect(await noteCount(author)).toBe(40);
		await author.getByRole('button', { name: 'Publish' }).click();

		await expect(author.getByLabel('Title')).toHaveValue(title);
		await expect(author.getByRole('region', { name: 'Level preview' })).toBeVisible();
		await expect(author.getByLabel('Note', { exact: true })).toHaveCount(0);
		await author.getByRole('button', { name: 'Add a note' }).click();
		await expect(author.getByLabel('Note', { exact: true })).toBeFocused();
		await author.keyboard.type('Sung by Tim.');
		await author.getByLabel('I made the charts and may share this song').check();
		await author.getByRole('button', { name: 'Publish' }).click();
		await expect(author).toHaveURL(new RegExp(`${levelPath}$`));
		await expect(author.getByRole('main').getByText('Sung by Tim.').first()).toBeVisible();
		await author.getByText('Edit details').click();
		await expect(author.getByLabel('Note', { exact: true })).toHaveValue('Sung by Tim.');
		const level = await author.request.get(`/api/v1${levelPath}`);
		expect(await level.json()).toMatchObject({ title, version: 2 });
	});

	await test.step('profile, with ways to the own levels and the settings', async () => {
		const header = author.getByRole('navigation', { name: 'Main' });
		await header.getByRole('link', { name: 'Author' }).click();
		await expect(author.getByRole('heading', { level: 1, name: 'Author' })).toBeVisible();
		await expect(author.locator('dt:text-is("Downloads") + dd')).toHaveText('1');
		const profilePath = new URL(author.url()).pathname;

		await header.getByRole('link', { name: 'Create' }).click();
		const own = author.getByRole('listitem').filter({ hasText: title });
		await expect(own).toContainText('Public');
		await expect(own).toContainText(/1\s*thumbs up/);

		await author.goto(profilePath);
		await author.getByRole('main').getByRole('link', { name: 'Settings' }).click();
		await expect(author.getByRole('textbox', { name: 'Display name' })).toHaveValue('Author');

		await visitor.goto(profilePath);
		await expect(visitor.getByRole('link', { name: title })).toBeVisible();
		await expect(visitor.getByRole('link', { name: 'Settings' })).toHaveCount(0);
		await visitor.goto(levelPath);
	});

	await test.step('comment, and take it back', async () => {
		const comments = moderator.getByRole('region', { name: 'Comments' });
		await comments.getByLabel('Your comment').fill('Great flow in the chorus.');
		await comments.getByRole('button', { name: 'Comment' }).click();
		await expect(comments.getByRole('listitem')).toContainText('Great flow in the chorus.');
		await visitor.reload();
		await expect(visitor.getByText('Great flow in the chorus.')).toBeVisible();
		await comments.getByRole('button', { name: 'Delete' }).click();
		await expect(comments.getByText('Nobody has said anything yet.')).toBeVisible();
		await visitor.reload();
		await expect(visitor.getByText('Nobody has said anything yet.')).toBeVisible();
	});

	await test.step('report', async () => {
		await visitor.getByRole('button', { name: 'More' }).click();
		await visitor.getByRole('link', { name: 'Report' }).click();
		await visitor.getByLabel('Reason').selectOption('offensive');
		await visitor.getByLabel('Details').fill('The cover is offensive.');
		await visitor.getByRole('button', { name: 'Send report' }).click();
		await expect(visitor.getByText('A moderator will look')).toBeVisible();
	});

	await test.step('hide', async () => {
		await grantAdmin(`moderator-${run}@example.org`);
		await moderator.goto('/admin/reports');
		const report = moderator.getByRole('listitem').filter({ hasText: title });
		await report.getByRole('button', { name: 'Hide level' }).click();
		await expect(moderator.getByText('No open reports.')).toBeVisible();
		await expect
			.poll(() => newestMailText(`author-${run}@example.org`))
			.toContain('A moderator decided');

		expect((await visitor.goto(levelPath))?.status()).toBe(404);
		await visitor.goto(`/browse?q=${encodeURIComponent(title)}`);
		await expect(visitor.getByText('No level matches.')).toBeVisible();
		const archive = await visitor.request.get(`/api${levelPath}/archive`);
		expect(archive.status()).toBe(404);
	});

	await test.step('delete the own level', async () => {
		await author.goto('/editor');
		const own = author.getByRole('listitem').filter({ hasText: title });
		await own.getByRole('button', { name: `Delete ${title}` }).click();
		await author.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
		await expect(author.getByText(`“${title}” is deleted.`)).toBeVisible();
		await expect(own).toHaveCount(0);
		expect((await author.request.get(levelPath)).status()).toBe(404);
	});
});
