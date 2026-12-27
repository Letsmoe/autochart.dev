import { describe, expect, it } from 'vitest';
import { nextAddress, withNext } from '#lib/components/site/nextAddress.ts';
import { countByDay } from '#lib/server/admin/overview.ts';
import { parseLevelDetails, readLevelUpload } from '#lib/server/levels/levelInput.ts';
import { parseSearchFilters } from '#lib/server/levels/search.ts';
import { parseReport } from '#lib/server/moderation/reports.ts';
import { resolveClientAddress } from '#lib/server/security/clientAddress.ts';
import { applySecurityHeaders } from '#lib/server/security/headers.ts';
import { RateLimiter } from '#lib/server/security/rateLimiter.ts';
import { addAssetHeaders } from '../../server/assetHeaders.js';

function form(fields: Record<string, string>): FormData {
	const data = new FormData();
	for (const [name, value] of Object.entries(fields)) {
		data.append(name, value);
	}
	return data;
}

describe('level details', () => {
	const song = { songLicence: 'ccBy4', songSource: 'https://songs.example.org/one' };
	const valid = { title: ' Neon ', visibility: 'public', tags: 'Rock, rock, Fast  Paced', ...song };

	it('trims, lowercases and deduplicates', () => {
		expect(parseLevelDetails(form(valid))).toMatchObject({
			title: 'Neon',
			tags: ['rock', 'fast paced']
		});
	});

	it('refuses a missing title, an unknown visibility and too many tags', () => {
		expect(() => parseLevelDetails(form({ ...valid, title: ' ' }))).toThrow('title');
		expect(() => parseLevelDetails(form({ ...valid, visibility: 'secret' }))).toThrow('draft');
		expect(() => parseLevelDetails(form({ ...valid, tags: 'a,b,c,d,e,f' }))).toThrow('tags');
	});

	it('asks why the song may be shared, and for a safe link under a public licence', () => {
		const withSong = (songLicence: string, songSource: string) =>
			parseLevelDetails(form({ ...valid, songLicence, songSource }));

		expect(withSong('ccBy4', song.songSource)).toMatchObject(song);
		expect(withSong('own', '')).toMatchObject({ songLicence: 'own', songSource: '' });
		expect(() => withSong('', '')).toThrow('why');
		expect(() => withSong('toString', '')).toThrow('why');
		expect(() => withSong('cc0', '')).toThrow('link');
		expect(() => withSong('own', 'javascript:alert(1)')).toThrow('web address');
	});

	it('keeps what a replacement leaves out', () => {
		const current = parseLevelDetails(form(valid));

		expect(parseLevelDetails(form({ title: 'New' }), current)).toEqual({
			...current,
			title: 'New'
		});
	});
});

describe('level upload', () => {
	function upload(archive: Uint8Array<ArrayBuffer>, mayShare = 'yes') {
		const data = form({ mayShare });
		data.set('archive', new File([archive], 'level.zip'));
		return readLevelUpload(data);
	}

	it('reads the zip', async () => {
		expect(await upload(new Uint8Array([1, 2]))).toEqual(new Uint8Array([1, 2]));
	});

	it('refuses one without the statement that it may be shared', async () => {
		await expect(upload(new Uint8Array([1]), '')).rejects.toThrow('may share');
	});

	it('refuses an empty file and one that is too large', async () => {
		await expect(upload(new Uint8Array())).rejects.toThrow('zip');
		await expect(upload(new Uint8Array(40_000_001))).rejects.toThrow('40 MB');
	});
});

describe("the days of an admin's chart", () => {
	it('are the last thirty, with those on which nothing happened', () => {
		const now = new Date('2030-03-01T09:00:00Z');
		const dates = ['2030-03-01T08:00:00Z', '2030-02-28T23:59:59Z', '2030-02-28T00:00:00Z'];
		const days = countByDay(
			[...dates, '2029-12-31T00:00:00Z'].map((date) => new Date(date)),
			now
		);

		expect(days).toHaveLength(30);
		expect(days[0]).toEqual({ day: '2030-01-31', count: 0 });
		expect(days.slice(-2)).toEqual([
			{ day: '2030-02-28', count: 2 },
			{ day: '2030-03-01', count: 1 }
		]);
	});
});

describe('search filters', () => {
	it('ignores values that make no sense', () => {
		const filters = parseSearchFilters(
			new URLSearchParams('difficulty=Impossible&minimumSpeed=-1&page=abc&sort=random')
		);

		expect(filters).toMatchObject({
			difficulty: '',
			minimumNotesPerSecond: undefined,
			page: 1,
			sort: 'recommended'
		});
	});
});

describe('reports', () => {
	it('leaves copyright to the takedown notice', () => {
		expect(() => parseReport(form({ reason: 'copyright' }))).toThrow('reason');
		expect(parseReport(form({ reason: 'broken' })).reason).toBe('broken');
		expect(() => parseReport(form({ reason: 'toString' }))).toThrow('reason');
	});
});

describe('client address', () => {
	const headers = new Headers({ 'cf-connecting-ip': '203.0.113.9' });
	const socket = () => '10.0.0.1';

	it('trusts Cloudflare only when told to', () => {
		expect(resolveClientAddress(headers, socket, false)).toBe('10.0.0.1');
		expect(resolveClientAddress(headers, socket, true)).toBe('203.0.113.9');
	});

	it('ignores a header that is no address', () => {
		const forged = new Headers({ 'cf-connecting-ip': 'nonsense' });

		expect(resolveClientAddress(forged, socket, true)).toBe('10.0.0.1');
	});
});

describe('headers', () => {
	function headersFor(path: string, hasSession = false) {
		const headers = new Headers();
		applySecurityHeaders(headers, new URL(path, 'https://example.org'), hasSession);
		return headers;
	}

	it('isolates the editor only', () => {
		expect(headersFor('/editor').get('cross-origin-embedder-policy')).toBe('require-corp');
		expect(headersFor('/editor').get('cross-origin-opener-policy')).toBe('same-origin');
		expect(headersFor('/editorial').get('cross-origin-opener-policy')).toBeNull();
		expect(headersFor('/').get('cross-origin-embedder-policy')).toBeNull();
	});

	it('never lets a page with a session be cached', () => {
		expect(headersFor('/', true).get('cache-control')).toBe('private, no-store');
	});

	it('marks assets as embeddable, pages and the API not', () => {
		const assetHeaders = (url: string) => {
			const set: string[] = [];
			const response = { setHeader: (name: string) => set.push(name) };
			addAssetHeaders({ url } as never, response as never);
			return set;
		};

		expect(assetHeaders('/_app/immutable/workers/worker.js')).not.toEqual([]);
		expect(assetHeaders('/levels/abc')).toEqual([]);
		expect(assetHeaders('/api/files/abc.png')).toEqual([]);
	});

	it('lets files of the generator be kept only under the hash of their content', () => {
		const cachingOf = (url: string) => {
			const headers = new Map<string, string>();
			const setHeader = (name: string, value: string) => headers.set(name, value);
			addAssetHeaders({ url } as never, { setHeader } as never);
			return headers.get('Cache-Control');
		};

		expect(cachingOf('/generation/encoder.onnx?v=12ab')).toContain('immutable');
		expect(cachingOf('/generation/files.json')).toBeUndefined();
	});
});

describe('rate limiter', () => {
	it('allows the maximum per window and key', () => {
		const limiter = new RateLimiter(2, 1000);

		expect([limiter.allow('a', 0), limiter.allow('a', 1), limiter.allow('a', 2)]).toEqual([
			true,
			true,
			false
		]);
		expect(limiter.allow('b', 2)).toBe(true);
		expect(limiter.allow('a', 1000)).toBe(true);
	});
});

describe('address after signing in', () => {
	it('stays on this site', () => {
		const next = (value: string) => nextAddress(new URLSearchParams({ next: value }));

		expect(next('/my-levels')).toBe('/my-levels');
		expect(next('//evil.example')).toBe('/');
		expect(next('/\\evil.example')).toBe('/');
		expect(next('https://evil.example')).toBe('/');
	});

	it('is handed on from page to page', () => {
		const from = (next: string) => withNext('/sign-up', new URLSearchParams({ next }));

		expect(from('/levels/abc')).toBe('/sign-up?next=%2Flevels%2Fabc');
		expect(from('//evil.example')).toBe('/sign-up');
	});
});
