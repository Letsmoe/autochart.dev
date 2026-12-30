import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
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
