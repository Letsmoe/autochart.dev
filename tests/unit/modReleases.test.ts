import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createModReleases } from '#lib/server/modReleases.ts';
import { startFakeBucket } from '../support/fakeBucket';

const announcementPath = '/latest/download/update.txt';

describe('the mod’s releases', () => {
	let github: Awaited<ReturnType<typeof startFakeBucket>>;

	beforeAll(async () => {
		github = await startFakeBucket();
	});
	afterAll(() => github.stop());
	beforeEach(() => {
		github.files.clear();
		github.requests.length = 0;
	});

	it('passes the announcement on and asks for it again after a while', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		const releases = createModReleases(github.endpoint);
		github.files.set(announcementPath, Buffer.from('signature\n{"notes":"Jóga"}\n'));
		expect(await releases.announcement()).toBe('signature\n{"notes":"Jóga"}\n');

		github.files.set(announcementPath, Buffer.from('newer'));
		expect(await releases.announcement()).toContain('signature');
		vi.advanceTimersByTime(5 * 60_000);
		expect(await releases.announcement()).toBe('newer');
		expect(github.requests).toHaveLength(2);
		vi.useRealTimers();
	});

	it('knows a release without an announcement from one that cannot be asked', async () => {
		const releases = createModReleases(github.endpoint);
		github.failWith(500);
		await expect(releases.announcement()).rejects.toMatchObject({ status: 502 });
		expect(await releases.announcement()).toBeUndefined();
	});

	it('passes a package on with its size', async () => {
		github.files.set('/download/v0.3.0/AutoChart.qmod', Buffer.from('package'));
		const published = await createModReleases(github.endpoint).package('0.3.0', 'AutoChart.qmod');
		expect(published.headers.get('Content-Length')).toBe('7');
		expect(await published.text()).toBe('package');
	});

	it.each([
		['0.3.0', 'AutoChart-PC.zip'],
		['0.3.0', 'other.zip'],
		['../../other', 'AutoChart.qmod']
	])('has no file %s/%s', async (version, name) => {
		const releases = createModReleases(github.endpoint);
		await expect(releases.package(version, name)).rejects.toMatchObject({ status: 404 });
	});
});
