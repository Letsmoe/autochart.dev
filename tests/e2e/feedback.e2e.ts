import { gunzipSync } from 'node:zlib';
import type { Page, Request } from '@playwright/test';
import { expect, test } from '../support/browserTest';

const visitorAgent =
	'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

test('send a problem, which becomes an issue and shows in the list', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'Ideas or problems?' }).click();
	await page.getByLabel('What is it?').selectOption('Problem');
	await page.getByLabel('In short').fill('The preview stays silent');
	await page.getByLabel('Details').fill('I pressed play and heard nothing.');
	await expect(page.getByLabel('Also tell which browser')).toBeChecked();
	await page.getByRole('button', { name: 'Send', exact: true }).click();

	await expect(page.getByText('Thank you!')).toBeVisible();
	const issueAddress = await page.getByRole('link', { name: 'on GitHub' }).getAttribute('href');
	const sent = page.getByRole('region', { name: 'Sent so far' });
	const entry = sent.getByRole('link', { name: 'The preview stays silent' });
	await expect(entry).toHaveAttribute('href', String(issueAddress));
	await expect(entry).toContainText('Problem');
	await expect(entry).toContainText('Open');
});

interface UsageEvent {
	event: string;
	properties: Record<string, unknown>;
}

function eventsOf(request: Request): UsageEvent[] {
	const body = request.postDataBuffer();
	if (body === null) return [];
	let text = body.toString();
	if (body[0] === 0x1f && body[1] === 0x8b) text = gunzipSync(body).toString();
	if (text.startsWith('data=')) text = String(new URLSearchParams(text).get('data'));
	if (!/^[[{]/.test(text)) text = Buffer.from(text, 'base64').toString();
	const sent = JSON.parse(text) as UsageEvent[] | UsageEvent | { batch: UsageEvent[] };
	if ('batch' in sent) return sent.batch;
	return [sent].flat();
}

/** Collects what would go to PostHog, which leaves out browsers that say they are automated. */
async function collectEvents(page: Page): Promise<UsageEvent[]> {
	const events: UsageEvent[] = [];
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'webdriver', { get: () => false });
		Object.defineProperty(navigator, 'userAgentData', { get: () => undefined });
	});
	await page.route('https://eu.i.posthog.com/**', (route) => {
		events.push(...eventsOf(route.request()));
		return route.fulfill({ json: { status: 1 }, headers: { 'access-control-allow-origin': '*' } });
	});
	return events;
}

test.describe('usage statistics', () => {
	test.use({ userAgent: visitorAgent });

	test('count kinds of pages, and keep nothing in the browser', async ({ page, context }) => {
		const events = await collectEvents(page);
		await page.goto('/browse?q=secret-search');
		await page.getByRole('link', { name: 'Privacy' }).click();
		const pages = () =>
			events
				.filter(({ event }) => event === '$pageview')
				.map((event) => event.properties.$pathname);
		await expect.poll(pages, { timeout: 15_000 }).toEqual(['/browse', '/legal/privacy']);
		expect(JSON.stringify(events)).not.toContain('secret-search');
		expect(events[0].properties.distinct_id).toBe('$posthog_cookieless');

		expect(await context.cookies()).toEqual([]);
		const stored = await page.evaluate(() => [
			...Object.keys(localStorage),
			...Object.keys(sessionStorage)
		]);
		expect(stored.filter((key) => /ph_|posthog/.test(key))).toEqual([]);
	});

	test('end when the visitor declines', async ({ page }) => {
		const events = await collectEvents(page);
		await page.goto('/legal/privacy');
		await expect.poll(() => events.length, { timeout: 15_000 }).toBeGreaterThan(0);
		await page.getByLabel('Count my visits in this browser').uncheck();
		const countBefore = events.length;
		await page.goto('/browse');
		// Longer than PostHog collects events before it sends them
		await page.waitForTimeout(4000);
		expect(events).toHaveLength(countBefore);
	});
});
