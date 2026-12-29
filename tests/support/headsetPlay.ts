/** A headset of the tests: it is linked through the page and sends plays as the mod does. */
import type { APIRequestContext, Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readLevel } from '#lib/level/index.ts';
import { chartObjects } from '#lib/server/rankings/chartObjects.ts';
import { expect } from './browserTest';
import { recordedPlay, recordingFile, type PlayOptions } from './recordedPlay';

export interface Player {
	page: Page;
	headers: { authorization: string };
}

/** Links a headset through the page and resolves to the headers it asks the site with. */
export async function linkHeadset(page: Page): Promise<Player['headers']> {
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

export const consentLabel = /Send my plays of levels from this site/;

/** Agrees to the leaderboards, without which no play is taken. */
export async function takePart(page: Page): Promise<void> {
	await page.goto('/headset');
	await page.getByLabel(consentLabel).check();
	await page.getByRole('button', { name: 'Take part' }).click();
	await expect(page.getByText('You take part.')).toBeVisible();
}

export function sendRecording(
	request: APIRequestContext,
	headers: Player['headers'],
	data: Buffer
) {
	return request.post('/api/v1/headset/plays', {
		headers: { ...headers, 'content-type': 'application/octet-stream' },
		data
	});
}

/** Sends a play as the mod does, trying again until the site has rated the level and the time suffices. */
export async function play({ page, headers }: Player, levelPath: string, options: PlayOptions) {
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
