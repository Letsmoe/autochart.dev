import { expect, test } from '../support/browserTest';
import { joinAndConfirm } from '../support/browserAccounts';
import { createLevelUpload, levelFiles, tinyPng } from '../support/levelFixture';
import { strToU8, zipSync } from 'fflate';
import { makeSong } from '../support/songs';
import { openTab, skipIntroductions, unfold } from './editing';

const elements = [
	{ id: 'gate', kind: 'portal', position: [0, 3, -16], scale: [2, 2, 2], color: '#ff2d8e' },
	{ id: 'left', kind: 'line', position: [-4, 2, -10], scale: [0.1, 4, 0.1], color: '#1fd0ff' },
	{
		id: 'right',
		kind: 'line',
		position: [4, 2, -10],
		scale: [0.1, 4, 0.1],
		color: '#1fd0ff',
		cues: [{ beat: 8, position: [6, 2, -10] }]
	}
];

/** A level with a light show of its own. */
function showLevel(): Uint8Array {
	return zipSync({
		...levelFiles({ noteCount: 8 }),
		'Chart.elements.dat': strToU8(JSON.stringify({ version: 1, elements })),
		'song.egg': makeSong('Stage Song'),
		'cover.png': tinyPng()
	});
}

test.beforeEach(async ({ page }) => {
	await skipIntroductions(page);
});

test('save a stage, share it, and use it in another level', async ({ page }, testInfo) => {
	test.setTimeout(120_000);
	async function openLevel(buffer: Uint8Array): Promise<void> {
		await page.goto('/editor');
		await page.getByLabel('Song or level zip').setInputFiles({
			name: 'level.zip',
			mimeType: 'application/zip',
			buffer: Buffer.from(buffer)
		});
		await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
		await openTab(page, 'Stage');
	}
	const panel = page.getByRole('region', { name: 'Saved stages' });
	const email = `stages-${testInfo.testId}-${Date.now()}@example.org`;
	const name = `Neon gate ${Date.now()}`;
	await joinAndConfirm(page, 'Stage Maker', email);

	await openLevel(showLevel());
	await unfold(page, 'Saved stages');
	await panel.getByRole('button', { name: 'Save stage' }).click();
	const saving = page.getByRole('dialog', { name: 'Save stage' });
	await expect(saving).toContainText('Movements tied to this song stay out (1).');
	await saving.getByLabel('Name').fill(name);
	await saving.getByText('Share with everyone').click();
	await saving.getByRole('button', { name: 'Save' }).click();
	await expect(saving).toBeHidden({ timeout: 30_000 });
	await expect(panel.getByRole('button', { name: `Edit ${name}` })).toBeVisible();

	await openLevel(createLevelUpload({ noteCount: 8 }));
	await panel.getByRole('button', { name: 'Shared' }).click();
	await panel.getByLabel('Search').fill(name);
	await panel.getByRole('button', { name: 'Search' }).click();
	await panel.getByRole('button', { name: `Use ${name}` }).click();
	const using = page.getByRole('dialog', { name });
	await using.getByRole('button', { name: 'Replace' }).click();
	await expect(using).toBeHidden();
	await page.getByRole('button', { name: 'Undo' }).click();
	await panel.getByRole('button', { name: `Use ${name}` }).click();
	await using.getByRole('button', { name: 'Add' }).click();
	await expect(using).toBeHidden();

	const address = await panel.getByRole('link', { name: `Page of ${name}` }).getAttribute('href');
	await page.goto(String(address));
	await expect(page.getByRole('heading', { name })).toBeVisible();
	await expect(page.getByRole('group', { name: 'The stage in 3D' })).toBeVisible();
	await page.goto('/workshop?type=stage');
	await expect(page.getByRole('link', { name })).toBeVisible();

	// A picture with something in it is larger than what most requests may be
	const loaded = await page.request.get(`/api${String(address)}`);
	const { content } = (await loaded.json()) as { content: string };
	const detailed = Buffer.concat([Buffer.from(tinyPng()), Buffer.alloc(400_000)]);
	const saved = await page.request.post('/api/stages', {
		headers: { origin: new URL(page.url()).origin },
		multipart: {
			name: 'Detailed picture',
			isPublic: 'false',
			content,
			picture: { name: 'stage.png', mimeType: 'image/png', buffer: detailed }
		}
	});
	expect(saved.status()).toBe(201);
});
