import type { Page } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { grantAdmin, joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { linkHeadset, play, sendRecording } from '../support/headsetPlay';
import { createLevelUpload } from '../support/levelFixture';
import { publishLevel } from '../support/publishing';
import { skipIntroductions } from './editing';

const consentLabel = /Send my plays of levels from this site/;

async function agree(page: Page) {
	await page.goto('/headset');
	await page.getByLabel(consentLabel).check();
	await page.getByRole('button', { name: 'Take part' }).click();
	await expect(page.getByText('You take part.')).toBeVisible();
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
	// Its own seed, since the site takes the same movement only once, also from another test
	const recording = await play({ page, headers }, levelPath, { isHeadStill: true, seed: 93 });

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

test('dares a friend with a link, which goes to their headset until it is switched off', async ({
	newContext
}) => {
	test.setTimeout(180_000);
	const run = Date.now().toString(36);
	const title = `Dare ${run}`;
	const playerName = `Darer ${run}`;
	const page = await (await newContext()).newPage();
	const friend = await (await newContext()).newPage();
	const visitor = await (await newContext()).newPage();
	await joinAndConfirm(page, playerName, `darer-${run}@example.org`);
	const upload = createLevelUpload({ songName: title, noteCount: 12 });
	const levelPath = await publishLevel(page, title, '', upload);
	const headers = await linkHeadset(page);
	await agree(page);
	await play({ page, headers }, levelPath, { isHeadStill: true });

	await page.goto(levelPath);
	await page.getByRole('button', { name: 'dare a friend' }).click();
	const dialog = page.getByRole('dialog', { name: 'Dare a friend' });
	await expect(dialog).toContainText('race its ghost');
	await dialog.getByRole('button', { name: 'Make link' }).click();
	const address = await dialog.getByLabel('Link', { exact: true }).inputValue();
	const linkPath = new URL(address).pathname;
	const code = linkPath.split('/')[2];

	await visitor.goto(linkPath);
	await expect(visitor.getByRole('heading', { name: `Beat ${playerName}` })).toBeVisible();
	await expect(visitor.getByRole('link', { name: 'Get the mod' })).toBeVisible();
	await expect(visitor.locator('meta[property="og:title"]')).toHaveAttribute(
		'content',
		new RegExp(`^Beat ${playerName}: [\\d,]+ on ${title}$`)
	);

	await joinAndConfirm(friend, `Friend ${run}`, `friend-${run}@example.org`);
	const friendHeaders = await linkHeadset(friend);
	const sent = async () => {
		const answer = await friend.request.get('/api/v1/headset/score-link', {
			headers: friendHeaders
		});
		return ((await answer.json()) as { sent: { code: string } | null }).sent;
	};
	expect(await sent()).toBeNull();
	await friend.goto(linkPath);
	await expect(friend.getByRole('button', { name: 'Add friend' })).toBeVisible();
	await friend.getByRole('button', { name: 'Send to my headset' }).click();
	await expect(friend.getByText('Open AutoChart on your headset.')).toBeVisible();
	expect(await sent()).toMatchObject({ code, playerName, level: { title } });
	const replay = await friend.request.get(`/api/v1/score-links/${code}/replay`, {
		headers: friendHeaders
	});
	expect(replay.status()).toBe(200);

	await page.goto('/settings/rankings');
	await page.getByRole('button', { name: 'Switch off' }).click();
	await expect(page.getByRole('heading', { name: 'Your dare links' })).toHaveCount(0);
	expect(await sent()).toBeNull();
	const gone = await visitor.goto(linkPath);
	expect(gone?.status()).toBe(404);
});

test('marks in the editor where the maker of a level missed', async ({ page }) => {
	test.setTimeout(120_000);
	await skipIntroductions(page);
	const run = Date.now().toString(36);
	await joinAndConfirm(page, 'Missing maker', `missing-${run}@example.org`);
	const headers = await linkHeadset(page);
	await agree(page);
	const levelPath = await publishLevel(page, `Missed ${run}`);
	await play({ page, headers }, levelPath, { missed: [7] });

	await page.goto(`/editor?level=${levelPath.split('/').at(-1)}`);
	await page.getByRole('tab', { name: /Hints/ }).click();
	const missed = page.getByRole('list', { name: 'Missed in your plays' });
	await expect(missed.getByRole('button')).toContainText('Missed 100% of the time');
	await missed.getByRole('button').click();
});

function probedStreams(file: string): Record<string, string>[] {
	const found = execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file]);
	const { streams } = JSON.parse(found.toString()) as { streams: Record<string, string>[] };
	return streams;
}

/** Decibels below the loudest a file can be. */
function loudnessOf(file: string): number {
	const filter = ['-af', 'volumedetect', '-vn', '-f', 'null', '-'];
	const { stderr } = spawnSync('ffmpeg', ['-hide_banner', '-i', file, ...filter]);
	return Number(/max_volume: (-?[\d.]+) dB/.exec(stderr.toString())?.[1]);
}

test('makes a clip of a replay', async ({ newContext }) => {
	test.setTimeout(400_000);
	const run = Date.now().toString(36);
	const title = `Clip ${run}`;
	// Lasts longer than the shortest clip
	const noteCount = 26;
	const playerName = `Clipper ${run}`;
	const page = await (await newContext()).newPage();
	await joinAndConfirm(page, playerName, `clipper-${run}@example.org`);
	const upload = createLevelUpload({ songName: title, noteCount });
	const levelPath = await publishLevel(page, title, '', upload);
	const headers = await linkHeadset(page);
	await agree(page);
	await play({ page, headers }, levelPath, {});

	const watch = async () => {
		await page.goto(levelPath);
		await page.getByRole('button', { name: `Watch the play of ${playerName}` }).click();
		await expect(page.getByRole('region', { name: 'Replay' })).toContainText('combo');
	};
	const share = page.getByRole('button', { name: 'Share clip' });

	await watch();
	await share.click();
	const dialog = page.getByRole('dialog', { name: 'Share clip' });
	await expect(dialog).toContainText('licensed under CC BY 4.0');
	await dialog.getByLabel('Length').fill('10');

	await test.step('making it can be cancelled', async () => {
		await dialog.getByRole('button', { name: 'Make video' }).click();
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect(dialog.getByRole('button', { name: 'Make video' })).toBeVisible();
	});

	await test.step('it is a vertical video with sound of the same length', async () => {
		await dialog.getByRole('button', { name: 'Make video' }).click();
		const link = dialog.getByRole('link', { name: 'Download' });
		await expect(link).toBeVisible({ timeout: 240_000 });
		const download = page.waitForEvent('download');
		await link.click();
		const file = await (await download).path();
		const [picture, sound] = probedStreams(file);
		expect(picture).toMatchObject({ codec_name: 'h264', width: 1080, height: 1920 });
		expect(sound.codec_name).toBe('aac');
		expect(Number(picture.duration)).toBeCloseTo(10, 1);
		expect(Number(sound.duration)).toBeCloseTo(Number(picture.duration), 2);
		expect(loudnessOf(file)).toBeGreaterThan(-30);
	});
});
