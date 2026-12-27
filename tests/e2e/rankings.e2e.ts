import type { APIRequestContext, Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readLevel } from '#lib/level/index.ts';
import { chartObjects } from '#lib/server/rankings/chartObjects.ts';
import { grantAdmin, joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { publishLevel } from '../support/publishing';
import { recordedPlay, recordingFile, type PlayOptions } from '../support/recordedPlay';

const consentLabel = /Send my plays of levels from this site/;

/** Links a headset through the page and resolves to the headers it asks the site with. */
async function linkHeadset(page: Page): Promise<{ authorization: string }> {
	const { request } = page;
	const started = await request.post('/api/v1/headset-links', { data: {} });
	const { code, secret } = (await started.json()) as { code: string; secret: string };
	await page.goto('/headset');
	await page.getByLabel('Character 1 of 8').pressSequentially(code);
	await page.getByRole('button', { name: 'Link', exact: true }).click();
	await expect(page.getByText('Your headset goes on by itself.')).toBeVisible();
	const claimed = await request.post('/api/v1/headset-links/claim', { data: { secret } });
	const { token } = (await claimed.json()) as { token: string };
	return { authorization: `Bearer ${token}` };
}

async function agree(page: Page) {
	await page.goto('/headset');
	await page.getByLabel(consentLabel).check();
	await page.getByRole('button', { name: 'Take part' }).click();
	await expect(page.getByText('You take part.')).toBeVisible();
}

interface Player {
	page: Page;
	headers: { authorization: string };
}

/** Sends a play as the mod does, trying again until the site has rated the level and the time suffices. */
async function play({ page, headers }: Player, levelPath: string, options: PlayOptions) {
	const { request } = page;
	const tickets = await request.post('/api/v1/headset/plays/tickets', { headers, data: {} });
	const { tickets: open } = (await tickets.json()) as { tickets: string[] };
	const downloaded = await request.get(`/api${levelPath}/archive`);
	const archive = new Uint8Array(await downloaded.body());
	const { difficulties, info } = await readLevel(archive);
	const levelHash = createHash('sha256').update(archive).digest('hex');
	const head = { ticket: open[0], levelHash, difficulty: 'Expert' };
	const objects = chartObjects(difficulties[0], info.beatsPerMinute);
	const data = Buffer.from(recordingFile(recordedPlay(objects, head, options)));
	const send = async () => {
		const response = await sendRecording(request, headers, data);
		return response.status();
	};
	await expect.poll(send, { timeout: 60_000, intervals: [3000] }).toBe(201);
	return data;
}

function sendRecording(request: APIRequestContext, headers: Player['headers'], data: Buffer) {
	return request.post('/api/v1/headset/plays', {
		headers: { ...headers, 'content-type': 'application/octet-stream' },
		data
	});
}

test('asks for consent apart from linking a headset, and takes it back', async ({ page }) => {
	await joinAndConfirm(page, 'Careful player', `consent-${Date.now()}@example.org`);
	const headers = await linkHeadset(page);
	const ranking = async () => {
		const response = await page.request.get('/api/v1/headset/ranking', { headers });
		return (await response.json()) as { agreed: boolean; excluded: boolean };
	};
	const askForTickets = () =>
		page.request.post('/api/v1/headset/plays/tickets', { headers, data: {} });

	await expect(page.getByLabel(consentLabel)).not.toBeChecked();
	expect(await ranking()).toEqual({ agreed: false, excluded: false });
	expect((await askForTickets()).status()).toBe(403);

	await agree(page);
	expect(await ranking()).toEqual({ agreed: true, excluded: false });
	expect((await askForTickets()).status()).toBe(200);

	await page.goto('/settings');
	await page
		.getByRole('region', { name: 'Rankings and privacy' })
		.getByRole('link', { name: 'Open' })
		.click();
	await page.getByRole('combobox', { name: 'Country' }).selectOption('NZ');
	await page.getByRole('button', { name: 'Save' }).click();
	await page.reload();
	await expect(page.getByRole('combobox', { name: 'Country' })).toHaveValue('NZ');

	await page.getByRole('button', { name: 'Object and delete my log' }).click();
	await expect(page.getByText('You have objected.')).toBeVisible();

	await page.getByRole('button', { name: 'Leave the leaderboards' }).click();
	await page.getByRole('button', { name: 'Leave and delete' }).click();
	await expect(page.getByLabel(consentLabel)).not.toBeChecked();
	expect(await ranking()).toEqual({ agreed: false, excluded: false });
});

test('makes friends, and blocks without telling', async ({ newContext }) => {
	const run = Date.now().toString(36);
	const ann = await (await newContext()).newPage();
	const ben = await (await newContext()).newPage();
	await joinAndConfirm(ann, `Ann ${run}`, `ann-${run}@example.org`);
	await joinAndConfirm(ben, `Ben ${run}`, `ben-${run}@example.org`);
	const benPath = await ben
		.getByRole('navigation', { name: 'Main' })
		.getByRole('link', { name: `Ben ${run}` })
		.getAttribute('href');

	await ann.goto(String(benPath));
	await ann.getByRole('button', { name: 'Add friend' }).click();
	await expect(ann.getByRole('button', { name: 'Take request back' })).toBeVisible();

	await ben.goto('/friends');
	const received = ben.getByRole('region', { name: 'Want to be your friend' });
	await received.getByRole('button', { name: `Accept: Ann ${run}` }).click();
	const friends = ben.getByRole('region', { name: 'Your friends' });
	await expect(friends.getByRole('link', { name: `Ann ${run}` })).toBeVisible();

	await ann.goto('/friends');
	await expect(
		ann.getByRole('region', { name: 'Your friends' }).getByRole('link', { name: `Ben ${run}` })
	).toBeVisible();

	await friends.getByRole('link', { name: `Ann ${run}` }).click();
	await ben.getByRole('button', { name: 'Block' }).click();
	await expect(ben.getByRole('button', { name: 'Unblock' })).toBeVisible();
	await ann.goto(String(benPath));
	await ann.getByRole('button', { name: 'Add friend' }).click();
	await expect(ann.getByRole('button', { name: 'Take request back' })).toBeVisible();
	await ben.goto('/friends');
	await expect(ben.getByRole('region', { name: 'Blocked' })).toBeVisible();
	await expect(ben.getByRole('region', { name: 'Want to be your friend' })).toHaveCount(0);
});

test('shows a play on its board, where a moderator removes and restores it', async ({
	newContext
}) => {
	test.setTimeout(180_000);
	const run = Date.now().toString(36);
	const title = `Board ${run}`;
	const playerName = `Player ${run}`;
	const author = await (await newContext()).newPage();
	const page = await (await newContext()).newPage();
	const admin = await (await newContext()).newPage();
	await joinAndConfirm(author, `Author ${run}`, `author-${run}@example.org`);
	const upload = createLevelUpload({ songName: title, noteCount: 12 });
	const levelPath = await publishLevel(author, title, '', upload);

	await joinAndConfirm(page, playerName, `player-${run}@example.org`);
	const headers = await linkHeadset(page);
	await agree(page);
	const recording = await play({ page, headers }, levelPath, { isHeadStill: true });

	await test.step('the same recording does not count twice', async () => {
		expect((await sendRecording(page.request, headers, recording)).status()).toBe(410);
	});

	const board = (visitor: Page) => visitor.getByRole('region', { name: 'Leaderboard' });
	await test.step('everybody sees the play, marked as being checked', async () => {
		await author.goto(levelPath);
		await expect(board(author).getByRole('link', { name: playerName })).toBeVisible();
		await expect(board(author)).toContainText('being checked');
	});

	await test.step('everybody can watch it, and close it again', async () => {
		await board(author)
			.getByRole('button', { name: `Watch the play of ${playerName}` })
			.click();
		const replay = author.getByRole('region', { name: 'Replay' });
		await expect(replay).toContainText(playerName);
		await expect(replay).toContainText('combo');
		await replay.getByRole('button', { name: 'Close the replay' }).click();
		await expect(replay).toHaveCount(0);
		// The preview plays on, which slows down the other pages on machines without a graphics card
		await author.goto(levelPath);
	});

	await test.step('another player reports it', async () => {
		await board(author)
			.getByRole('button', { name: `Report the play of ${playerName}` })
			.click();
		await author.getByLabel('What looks wrong?').fill('The head never moves');
		await author.getByRole('button', { name: 'Send' }).click();
		await expect(author.getByText('A person will look at it.')).toBeVisible();
	});

	const entry = admin.getByRole('article').filter({ hasText: playerName });
	await test.step('a moderator finds it in the queue and removes it', async () => {
		await joinAndConfirm(admin, 'Moderator', `moderator-${run}@example.org`);
		expect((await admin.request.get('/admin/verification')).status()).toBe(404);
		await grantAdmin(`moderator-${run}@example.org`);
		await admin.goto('/admin/verification?kind=play');
		await expect(entry).toContainText('The head does not move');
		await expect(entry).toContainText('The head never moves');
		const download = admin.waitForEvent('download');
		await entry.getByRole('link', { name: 'Download the recording' }).click();
		expect((await download).suggestedFilename()).toBe('play.acrp');
		await entry.getByLabel('Reason, for the log').first().fill('A program');
		await entry.getByRole('button', { name: 'Remove play' }).click();
		await expect(entry).toHaveCount(0);
		await author.goto(levelPath);
		await expect(board(author)).toContainText('No scores yet');
	});

	await test.step('the decision is in the log and can be undone', async () => {
		await admin.goto('/admin/log');
		await expect(admin.getByText('A program').first()).toBeVisible();
		await admin.goto('/admin/verification?state=rejected');
		await entry.getByLabel('Reason, for the log').first().fill('Looked again');
		await entry.getByRole('button', { name: 'Back to waiting' }).click();
		await expect(entry).toHaveCount(0);
		await author.goto(levelPath);
		await expect(board(author).getByRole('link', { name: playerName })).toBeVisible();
	});

	await test.step('withdrawing takes the play off the board at once', async () => {
		await page.goto('/settings/rankings');
		await page.getByRole('button', { name: 'Leave the leaderboards' }).click();
		await page.getByRole('button', { name: 'Leave and delete' }).click();
		await expect(page.getByLabel(consentLabel)).toBeVisible();
		await author.goto(levelPath);
		await expect(board(author)).toContainText('No scores yet');
	});
});
