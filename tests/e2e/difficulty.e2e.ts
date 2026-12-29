import type { Page } from '@playwright/test';
import { surql, type RecordId, type Surreal } from 'surrealdb';
import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { publishLevel } from '../support/publishing';
import { connectAsRoot } from '../support/testDatabase';

interface Chart {
	id: RecordId;
	level: RecordId;
	title: string;
}

const played = ['Amber Tide', 'Paper Comets', 'Glass Orchard', 'Night Tram', 'Velvet Static'];
const unplayed: [string, number][] = [
	['Copper Sky', 4.5],
	['Lantern Drift', 3.4],
	['Iron Meadow', 7.5]
];

/** Where screenshots go; none are taken without it. */
const screenshots = process.env.SCREENSHOT_DIRECTORY;

async function capture(page: Page, name: string) {
	if (!screenshots) return;
	await page.screenshot({ path: `${screenshots}/${name}.png` });
}

async function ratedCharts(database: Surreal): Promise<Chart[]> {
	const [charts] = await database.query<[Chart[]]>(
		surql`SELECT id, level, level.title AS title FROM chart`
	);
	return charts;
}

async function setStars(database: Surreal, charts: Chart[], title: string, stars: number) {
	const chart = charts.find((known) => known.title === title);
	await database.query(surql`UPDATE ${chart?.id} SET stars = ${stars}`);
}

async function insertPlays(database: Surreal, email: string, charts: Chart[]) {
	const [[user]] = await database.query<[RecordId[]]>(
		surql`SELECT VALUE id FROM user WHERE email = ${email}`
	);
	for (const chart of charts.filter(({ title }) => played.includes(title))) {
		const play = {
			chart: chart.id,
			level: chart.level,
			user,
			score: 90_000,
			accuracy: 0.91,
			missCount: 0,
			maxCombo: 100,
			movementHash: crypto.randomUUID()
		};
		await database.query(surql`CREATE play CONTENT ${play}`);
	}
}

test('suggests levels from somebody’s own plays once they switch that on', async ({
	page,
	newContext
}) => {
	test.setTimeout(240_000);
	const author = await (await newContext()).newPage();
	await joinAndConfirm(author, 'Level maker', `maker-${Date.now()}@example.org`);
	const ownTitles = [...played, ...unplayed.map(([name]) => name)];
	for (const title of ownTitles) await publishLevel(author, title);

	const database = await connectAsRoot(process.env.E2E_SURREALDB_DATABASE);
	const missing = async () => {
		const known = (await ratedCharts(database)).map(({ title }) => title);
		return ownTitles.filter((title) => !known.includes(title));
	};
	await expect.poll(missing, { timeout: 90_000, intervals: [2000] }).toEqual([]);
	const charts = await ratedCharts(database);
	for (const title of played) await setStars(database, charts, title, 4);
	for (const [title, stars] of unplayed) await setStars(database, charts, title, stars);

	await page.setViewportSize({ width: 1440, height: 900 });
	const email = `player-${Date.now()}@example.org`;
	await joinAndConfirm(page, 'Steady player', email);
	await page.goto('/browse?sort=rightForYou');
	await expect(page.getByRole('link', { name: 'Take part in the leaderboards' })).toBeVisible();

	await page.goto('/headset');
	await page.getByLabel(/Send my plays of levels from this site/).check();
	await page.getByRole('button', { name: 'Take part' }).click();
	await expect(page.getByText('You take part.')).toBeVisible();

	await page.goto('/browse?sort=rightForYou');
	await capture(page, '1-switch-on');
	await page.getByRole('button', { name: 'Switch on' }).click();
	await expect(page.getByText('Play 5 more levels')).toBeVisible();
	await capture(page, '2-too-few-plays');

	await insertPlays(database, email, charts);
	await database.close();
	await page.reload();
	const nextSteps = page.getByRole('list', { name: 'Next step' });
	await expect(nextSteps.getByRole('link', { name: /Copper Sky/ })).toBeVisible();
	const comfortable = page.getByRole('list', { name: 'Comfortable' });
	await expect(comfortable.getByRole('link', { name: /Lantern Drift/ })).toBeVisible();
	await expect(page.getByRole('link', { name: /Iron Meadow/ })).toBeHidden();
	const chosen = page.getByRole('region', { name: 'Chosen level' });
	await expect(chosen.getByText('Right for you')).toBeVisible();
	await capture(page, '3-right-for-you');

	await page.goto('/browse?q=Iron');
	await expect(chosen.getByText('Hard for you')).toBeVisible();
	await capture(page, '4-browse-hard-sign');
	await chosen.getByRole('link', { name: 'Open' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Iron Meadow' })).toBeVisible();
	await expect(page.getByText('Hard for you')).toBeVisible();
	await capture(page, '5-level-page');

	await page.goto('/settings/rankings');
	await capture(page, '6-settings');
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/browse?sort=rightForYou');
	await capture(page, '7-phone');
});
