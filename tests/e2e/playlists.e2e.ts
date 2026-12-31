/** A level goes into a playlist, the playlist to a headset, and others find it. */
import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { publishLevel } from '../support/publishing';
import { skipIntroductions } from './editing';

test('put levels into a playlist, share it and send it to a headset', async ({
	page,
	request
}, testInfo) => {
	test.setTimeout(120_000);
	await skipIntroductions(page);
	await joinAndConfirm(page, 'List maker', `playlists-${Date.now()}@example.org`);
	const started = await request.post('/api/v1/headset-links', { data: {} });
	const { code, secret } = (await started.json()) as { code: string; secret: string };
	await page.goto('/headset');
	await page.getByLabel('Character 1 of 8').pressSequentially(code);
	await expect(page.getByLabel('Character 8 of 8')).toHaveValue(code.slice(-1));
	await page.getByRole('button', { name: 'Link', exact: true }).click();
	await expect(page.getByText('Your headset goes on by itself.')).toBeVisible();
	const claimed = await request.post('/api/v1/headset-links/claim', { data: { secret } });
	const { token } = (await claimed.json()) as { token: string };
	const firstPath = await publishLevel(page, 'Paper Lanterns');
	await publishLevel(page, 'Copper Rain');

	await page.goto(firstPath);
	await page.getByRole('button', { name: 'More' }).click();
	await page.getByRole('button', { name: 'Add to playlist' }).click();
	const dialog = page.getByRole('dialog', { name: 'Add to playlist' });
	await dialog.getByLabel('New playlist').fill('Evening set');
	await dialog.getByRole('button', { name: 'Create' }).click();
	await expect(dialog.getByRole('button', { name: /Evening set/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	await page.goto('/browse?q=Copper');
	await page.getByRole('button', { name: 'Add to playlist' }).click();
	await dialog.getByRole('button', { name: /Evening set/ }).click();
	await expect(dialog.getByRole('button', { name: /Evening set/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	await page.goto('/playlists?show=mine');
	await page.getByRole('link', { name: /Evening set/ }).click();
	const levels = page.getByRole('list', { name: 'Levels' }).getByRole('listitem');
	await expect(levels).toHaveCount(2);
	await levels.nth(1).getByRole('button', { name: 'Move up' }).click();
	await expect(levels.first()).toContainText('Copper Rain');

	await page.getByRole('button', { name: 'Edit' }).click();
	const editing = page.getByRole('dialog', { name: 'Edit playlist' });
	await editing.getByLabel('Description').fill('Slow ones first.');
	await editing.getByLabel('Who can see it').selectOption('public');
	await editing.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Slow ones first.')).toBeVisible();

	await page.getByRole('button', { name: 'Send to headset' }).click();
	await expect(page.getByRole('button', { name: 'On your headset' })).toBeVisible();
	const headers = { authorization: `Bearer ${token}` };
	const sent = await request.get('/api/v1/headset/playlists', { headers });
	expect(await sent.json()).toMatchObject({
		playlists: [{ title: 'Evening set', levels: [{ title: 'Copper Rain' }, {}] }]
	});
	await page.screenshot({ path: testInfo.outputPath('playlist.png') });

	await page.goto(firstPath);
	await page.getByRole('button', { name: 'More' }).click();
	await page.getByRole('button', { name: 'Add to playlist' }).click();
	await page.screenshot({ path: testInfo.outputPath('dialog.png') });

	await page.goto('/playlists');
	await expect(page.getByRole('link', { name: /Evening set/ })).toBeVisible();
	await page.screenshot({ path: testInfo.outputPath('playlists.png') });
	await page.setViewportSize({ width: 390, height: 844 });
	await page.getByRole('link', { name: /Evening set/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Evening set' })).toBeVisible();
	await page.screenshot({ path: testInfo.outputPath('playlistNarrow.png') });
});
