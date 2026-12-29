import { surql } from 'surrealdb';
import type { PublicChallenge } from '#lib/server/challenges/challengeViews.ts';
import { grantAdmin, joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { publishLevel } from '../support/publishing';
import { makeSong } from '../support/songs';
import { connectAsRoot } from '../support/testDatabase';

const hour = 3_600_000;

/** As the fields of the admin's form take it, in UTC. */
function fieldTime(hoursFromNow: number): string {
	return new Date(Date.now() + hoursFromNow * hour).toISOString().slice(0, 16);
}

/** Lets the clock pass one of the challenge's times, which only the database can. */
async function pass(title: string, field: 'mappingEndsAt' | 'votingEndsAt') {
	const surreal = await connectAsRoot(process.env.E2E_SURREALDB_DATABASE);
	const changes = { [field]: new Date() };
	await surreal.query(surql`UPDATE challenge MERGE ${changes} WHERE title = ${title}`);
	await surreal.close();
}

test('plan a weekly challenge, enter it, vote and see the winner', async ({ newContext }) => {
	test.setTimeout(150_000);
	const run = Date.now().toString(36);
	const title = `Week ${run}`;
	const songName = `Tune ${run}`;
	const entryTitle = `Entry ${run}`;
	const boss = await (await newContext()).newPage();
	const mapper = await (await newContext()).newPage();

	await joinAndConfirm(boss, `Boss ${run}`, `boss-${run}@example.org`);
	await grantAdmin(`boss-${run}@example.org`);
	await joinAndConfirm(mapper, `Mapper ${run}`, `mapper-${run}@example.org`);

	await test.step('the admin plans it', async () => {
		await boss.goto('/admin/challenges');
		await boss.getByLabel('Title').fill(title);
		await boss.getByLabel('Song file').setInputFiles({
			name: 'song.ogg',
			mimeType: 'audio/ogg',
			buffer: Buffer.from(makeSong(songName))
		});
		await boss.getByLabel('Artist').fill('Fixture Artist');
		await boss.getByLabel('Song name').fill(songName);
		await boss.getByLabel('Why you may share the song').selectOption('own');
		await boss.getByLabel('Mapping starts (UTC)').fill(fieldTime(-1));
		await boss.getByLabel('Mapping ends (UTC)').fill(fieldTime(48));
		await boss.getByLabel('Voting ends (UTC)').fill(fieldTime(96));
		await boss.getByRole('button', { name: 'Create' }).click();
		await expect(boss.getByRole('link', { name: title })).toBeVisible();
	});

	await test.step('the editor opens with its song', async () => {
		await mapper.goto('/');
		await mapper.getByRole('link', { name: 'Map this song' }).click();
		await expect(mapper.getByText(songName).first()).toBeVisible();
	});

	await test.step('a level of the song is entered while publishing', async () => {
		await mapper.goto('/publish');
		await mapper.getByLabel('Level file').setInputFiles({
			name: 'level.zip',
			mimeType: 'application/zip',
			buffer: Buffer.from(createLevelUpload({ songName }))
		});
		await mapper.getByLabel('Title').fill(entryTitle);
		await mapper.getByLabel('Why you may share the song').selectOption('own');
		await mapper.getByLabel(`Enter the weekly challenge “${title}”`).check();
		await mapper.getByLabel('I made the charts and may share this song').check();
		await mapper.getByRole('button', { name: 'Publish' }).click();
		await expect(mapper.getByRole('button', { name: 'Withdraw' })).toBeVisible();
	});

	await test.step('another song is not taken', async () => {
		await publishLevel(mapper, `Other ${run}`);
		await expect(mapper.getByRole('heading', { name: 'Weekly challenge' })).toHaveCount(0);
	});

	await test.step('somebody else votes without seeing counts', async () => {
		await pass(title, 'mappingEndsAt');
		await boss.goto('/');
		await boss.getByRole('link', { name: 'Vote', exact: true }).click();
		await boss.getByRole('button', { name: 'Vote', exact: true }).click();
		await expect(boss.getByRole('button', { name: 'Your vote' })).toBeVisible();
		await expect(boss.getByText('1 vote')).toHaveCount(0);
	});

	await test.step('the winner is shown, also to the mod', async () => {
		await pass(title, 'votingEndsAt');
		await mapper.goto('/');
		const banner = mapper.getByRole('region', { name: title });
		await expect(banner.getByText('Weekly challenge · Winner')).toBeVisible();
		await expect(banner.getByRole('link', { name: entryTitle })).toBeVisible();
		const response = await mapper.request.get('/api/v1/challenge');
		const { challenge } = (await response.json()) as { challenge: PublicChallenge };
		expect(challenge.phase).toBe('results');
		expect(challenge.entries).toMatchObject([{ title: entryTitle, votes: 1, winner: true }]);
	});
});
