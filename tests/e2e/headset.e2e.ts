import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { makeSong } from '../support/songs';
import { skipIntroductions } from './editing';

interface HeadsetAnswer {
	accountName: string;
	songs: { id: string; name: string }[];
}

test('links a headset, which then gets the songs of the account', async ({ page, request }) => {
	await skipIntroductions(page);
	await joinAndConfirm(page, 'Headset owner', `headset-${Date.now()}@example.org`);
	const started = await request.post('/api/v1/headset-links', { data: {} });
	const { code, secret } = (await started.json()) as { code: string; secret: string };
	const claim = () => request.post('/api/v1/headset-links/claim', { data: { secret } });
	expect((await claim()).status()).toBe(202);

	await page.goto('/editor');
	await page.getByRole('navigation', { name: 'Add a level' }).getByText('Headset').click();
	await page.getByLabel('Character 1 of 8').pressSequentially(code);
	await expect(page.getByLabel('Character 8 of 8')).toHaveValue(code.slice(-1));
	await page.getByRole('button', { name: 'Link', exact: true }).click();
	await expect(page.getByText('Your headset goes on by itself.')).toBeVisible();

	const { token } = (await (await claim()).json()) as { token: string };
	const headers = { authorization: `Bearer ${token}` };
	const song = makeSong('For the headset');
	await page.getByLabel('Song files').setInputFiles({
		name: 'For the headset.ogg',
		mimeType: 'audio/ogg',
		buffer: Buffer.from(song)
	});
	await expect(page.getByRole('button', { name: 'Remove For the headset' })).toBeVisible();

	const listed = (await (
		await request.get('/api/v1/headset', { headers })
	).json()) as HeadsetAnswer;
	expect(listed).toMatchObject({
		accountName: 'Headset owner',
		songs: [{ name: 'For the headset' }]
	});
	const file = await request.get(`/api/v1/headset/songs/${listed.songs[0].id}`, { headers });
	expect(new Uint8Array(await file.body())).toEqual(song);

	const friends = await request.get('/api/v1/headset/friends', { headers });
	expect(await friends.json()).toEqual({ friends: [], requests: [] });
	const found = await request.get('/api/v1/headset/players?name=nobody', { headers });
	expect(await found.json()).toEqual({ players: [] });
	const act = (action: string) =>
		request.post('/api/v1/headset/friends/nobody', { headers, data: { action } });
	expect((await act('block')).status()).toBe(400);
	expect((await act('add')).status()).toBe(404);
	expect((await request.get('/api/v1/headset/friends')).status()).toBe(401);

	await page.reload();
	await page.getByRole('button', { name: 'Unlink' }).click();
	await expect(page.getByText('Headset 1')).toBeHidden();
	expect((await request.get('/api/v1/headset', { headers })).status()).toBe(401);
});

test('keeps a code that is typed before the page has started', async ({ page }) => {
	await joinAndConfirm(page, 'Fast typist', `typist-${Date.now()}@example.org`);
	let start = (): void => {};
	const started = new Promise<void>((resolve) => (start = resolve));
	await page.route(/\.js$/, async (route) => {
		await started;
		await route.continue();
	});
	await page.goto('/headset', { waitUntil: 'commit' });
	const firstBox = page.getByLabel('Character 1 of 8');
	await firstBox.pressSequentially('ABC');
	await expect(firstBox).toHaveValue('ABC');
	start();
	await expect(page.getByLabel('Character 3 of 8')).toHaveValue('C');
	await expect(page.getByLabel('Character 4 of 8')).toBeFocused();
	await page.keyboard.type('DEFGH');
	await expect(page.getByLabel('Character 1 of 8')).toHaveValue('A');
	await expect(page.getByLabel('Character 8 of 8')).toHaveValue('H');
});

test('tells once in the editor how to link a headset, and again at the press of a button', async ({
	page
}) => {
	await page.addInitScript(() => {
		localStorage.setItem('editor-welcome-seen', 'yes');
		localStorage.setItem('editor-tutorial-seen', 'yes');
	});
	const openLevel = async () => {
		await page.goto('/editor');
		await page.getByLabel('Song or level zip').setInputFiles({
			name: 'level.zip',
			mimeType: 'application/zip',
			buffer: Buffer.from(createLevelUpload())
		});
		await expect(page.getByRole('button', { name: 'Publish' })).toBeAttached();
	};
	const reminder = page.getByRole('dialog', { name: 'Play it in your headset' });

	await openLevel();
	await expect(reminder).toBeVisible();
	await expect(reminder.getByRole('link', { name: 'Get the mod' })).toHaveAttribute('href', '/mod');
	await expect(reminder.getByRole('link', { name: 'Enter code' })).toHaveAttribute(
		'href',
		'/headset'
	);
	await reminder.getByRole('button', { name: 'Close' }).click();
	await expect(reminder).toBeHidden();

	await openLevel();
	const button = page.getByRole('button', { name: 'Headset', exact: true });
	await expect(button).toBeVisible();
	await expect(reminder).toBeHidden();
	await button.click();
	await expect(reminder).toBeVisible();
});

test('shows in the editor whether the level is on the linked headset', async ({
	page,
	request
}) => {
	await skipIntroductions(page);
	await joinAndConfirm(page, 'Level syncer', `syncer-${Date.now()}@example.org`);
	await page.goto('/editor');
	await page.getByLabel('Song or level zip').setInputFiles({
		name: 'level.zip',
		mimeType: 'application/zip',
		buffer: Buffer.from(createLevelUpload())
	});
	await expect(page.getByText('Saved in your account')).toBeVisible({ timeout: 20_000 });
	await page.getByRole('button', { name: 'Headset', exact: true }).click();
	await expect(page.getByRole('dialog', { name: 'Play it in your headset' })).toBeVisible();

	const started = await request.post('/api/v1/headset-links', { data: {} });
	const { code, secret } = (await started.json()) as { code: string; secret: string };
	const other = await page.context().newPage();
	await other.goto('/headset');
	await other.getByLabel('Character 1 of 8').pressSequentially(code);
	await other.getByRole('button', { name: 'Link', exact: true }).click();
	await expect(other.getByText('Your headset goes on by itself.')).toBeVisible();
	await other.close();
	const claimed = await request.post('/api/v1/headset-links/claim', { data: { secret } });
	const { token } = (await claimed.json()) as { token: string };
	const headers = { authorization: `Bearer ${token}` };

	// The open window notices the new headset by itself.
	const dialog = page.getByRole('dialog', { name: 'On your headset' });
	await expect(dialog.getByText('Not on it yet')).toBeVisible({ timeout: 15_000 });
	const { levels } = (await (await request.get('/api/v1/headset/levels', { headers })).json()) as {
		levels: { id: string }[];
	};
	const fetchLevel = () => request.get(`/api/v1/headset/levels/${levels[0].id}`, { headers });
	expect((await fetchLevel()).ok()).toBe(true);
	await expect(dialog.getByText('Up to date')).toBeVisible({ timeout: 15_000 });

	// The button tells the same without the window.
	await dialog.getByRole('button', { name: 'Close' }).click();
	const button = page.getByRole('button', { name: 'Headset', exact: true });
	await expect(button).toHaveAttribute('title', 'Up to date on your headset');
	await page.getByRole('button', { name: 'Column 1, row 3: empty' }).click();
	await expect(button).toHaveAttribute('title', 'Your latest changes are not on your headset yet');
	await expect(button).toHaveAttribute('title', 'Your headset has an older version', {
		timeout: 20_000
	});
	expect((await fetchLevel()).ok()).toBe(true);
	await page.reload();
	await page
		.getByRole('button', { name: /Fixture Song/ })
		.or(page.getByRole('link', { name: /Fixture Song/ }))
		.first()
		.click();
	await expect(button).toHaveAttribute('title', 'Up to date on your headset');
	await page.getByRole('button', { name: 'Column 2, row 3: empty' }).click();
	await button.click();
	await expect(dialog.getByText('Has an older version')).toBeVisible({ timeout: 20_000 });
});
