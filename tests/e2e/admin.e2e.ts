import { grantAdmin, joinAndConfirm, newestMailText, password } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { publishLevel } from '../support/publishing';
import { alteredCopy, makeSong } from '../support/songs';

const adminPages = [
	'',
	'/reports',
	'/takedowns',
	'/verification',
	'/songs',
	'/accounts',
	'/levels',
	'/log'
];

test('block a song, find it by its sound, give strikes and ban', async ({ newContext }) => {
	test.setTimeout(90_000);
	const run = Date.now().toString(36);
	const title = `Paper Moon ${run}`;
	const playerName = `Player ${run}`;
	const playerAddress = `player-${run}@example.org`;
	const player = await (await newContext()).newPage();
	const admin = await (await newContext()).newPage();

	await joinAndConfirm(player, playerName, playerAddress);
	const levelPath = await publishLevel(player, title);
	await joinAndConfirm(admin, 'Admin', `admin-${run}@example.org`);

	await test.step('nobody else sees the pages or can use their forms', async () => {
		for (const path of adminPages) {
			expect((await admin.request.get(`/admin${path}`)).status()).toBe(404);
		}
		const origin = new URL(admin.url()).origin;
		const attempt = await admin.request.post('/admin/songs?/block', {
			headers: { origin },
			form: { targetId: levelPath }
		});
		expect(attempt.status()).toBe(404);
	});

	await grantAdmin(`admin-${run}@example.org`);
	await admin.goto('/admin');
	await expect(admin.getByRole('heading', { name: 'New levels' })).toBeVisible();

	await test.step('find a song by another file of it', async () => {
		await admin.getByRole('navigation', { name: 'Admin pages' }).getByText('Blocked songs').click();
		await admin.getByLabel('Song file').setInputFiles({
			name: 'copy.ogg',
			mimeType: 'audio/ogg',
			buffer: Buffer.from(alteredCopy(makeSong(title)))
		});
		await admin.getByRole('button', { name: 'Find levels' }).click();
		const found = admin.getByRole('region', { name: 'Same recording as copy.ogg' });
		await expect(found.getByRole('link', { name: title })).toBeVisible();
	});

	await test.step('block it and remove its levels', async () => {
		await admin.goto(`/admin/levels?search=${encodeURIComponent(title)}`);
		await admin.getByRole('link', { name: 'Block song' }).click();
		await admin.getByRole('textbox', { name: 'Reason' }).fill('The label asked');
		await admin.getByLabel('Also remove every level').check();
		await admin.getByRole('button', { name: 'Block song' }).click();
		const struck = admin.getByRole('region', { name: 'Uploads are refused with' });
		const song = struck.getByRole('listitem').filter({ hasText: title }).first();
		await expect(song).toContainText('The label asked');
		await expect(song).toContainText('offline');
		await expect.poll(() => newestMailText(playerAddress)).toContain('The label asked');
	});

	await test.step('give a strike, which its receiver sees', async () => {
		await admin.goto(`/admin/accounts?search=${encodeURIComponent(playerName)}`);
		await admin.getByRole('link', { name: playerName }).click();
		const strikes = admin.getByRole('region', { name: 'Strikes' });
		await strikes.getByLabel('Reason').fill('Uploaded it again');
		await strikes.getByRole('button', { name: 'Give a strike' }).click();
		await expect(strikes.getByText('1 of 3')).toBeVisible();

		await player.goto('/settings');
		const own = player.getByRole('region', { name: 'Strikes' });
		await expect(own).toContainText('Uploaded it again');
		await expect(own.getByRole('button')).toHaveCount(0);
	});

	await test.step('ban for a week, and lift it', async () => {
		const suspension = admin.getByRole('region', { name: 'Suspension' });
		await suspension.getByLabel('Reason').fill('Insults');
		await suspension.getByRole('button', { name: 'Suspend' }).click();
		await expect(suspension).toContainText('Insults');

		await player.goto('/sign-in');
		await player.getByLabel('Mail address').fill(playerAddress);
		await player.getByLabel('Password').fill(password);
		await player.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
		await expect(player.getByText('Insults')).toBeVisible();

		await suspension.getByRole('button', { name: 'Lift suspension' }).click();
		await expect(suspension.getByRole('button', { name: 'Suspend' })).toBeVisible();
		await admin.goto('/admin/log');
		await expect(admin.getByText('Lift suspension').first()).toBeAttached();
	});
});
