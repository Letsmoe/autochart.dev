import { describe, expect, it } from 'vitest';
import { frameSizeWithin, levelIdOfAddress } from '#lib/server/levels/sharing.ts';
import { applySecurityHeaders } from '#lib/server/security/headers.ts';
import { embedCode } from '#lib/shared/embed.ts';

const origin = 'https://levels.example.org';
const policy = "default-src 'self'; frame-ancestors 'none'";

function headersFor(path: string) {
	const headers = new Headers({ 'Content-Security-Policy': policy });
	applySecurityHeaders(headers, new URL(path, origin), false);
	return headers;
}

describe('framing', () => {
	it('allows the embed page to be framed', () => {
		const headers = headersFor('/embed/levels/abcdefgh');

		expect(headers.get('x-frame-options')).toBeNull();
		expect(headers.get('content-security-policy')).toBe("default-src 'self'; frame-ancestors *");
	});

	it('refuses every other page', () => {
		const others = ['/levels/abcdefgh', '/embed', '/embed/levels/abcdefgh/more', '/oembed'];
		for (const path of others) {
			const headers = headersFor(path);

			expect(headers.get('x-frame-options')).toBe('DENY');
			expect(headers.get('content-security-policy')).toBe(policy);
		}
	});
});

describe('the embed code', () => {
	it('escapes what a title holds', () => {
		const code = embedCode(origin, { id: 'abcdefgh', title: `"><script>a('&')</script>` });

		expect(code).not.toContain('<script>');
		expect(code).toContain('title="&quot;&gt;&lt;script&gt;a(&#39;&amp;&#39;)&lt;/script&gt; on');
		expect(code).toContain(`src="${origin}/embed/levels/abcdefgh"`);
	});
});

describe('the address given to oEmbed', () => {
	it('is a level page of this site', () => {
		expect(levelIdOfAddress(`${origin}/levels/abcdefgh`, origin)).toBe('abcdefgh');
		expect(levelIdOfAddress(`${origin}/levels/abcdefgh?from=chat`, origin)).toBe('abcdefgh');
	});

	it('is nothing else', () => {
		const others = [
			'',
			'/levels/abcdefgh',
			'https://levels.example.org.evil.example/levels/abcdefgh',
			'https://evil.example/levels/abcdefgh',
			'http://levels.example.org/levels/abcdefgh',
			'https://levels.example.org:8443/levels/abcdefgh',
			'https://someone@levels.example.org/levels/abcdefgh',
			`blob:${origin}/levels/abcdefgh`,
			`${origin}/levels/abcdefgh/report`,
			`${origin}/users/abcdefgh`
		];
		for (const address of others) {
			expect(levelIdOfAddress(address, origin)).toBeUndefined();
		}
	});

	it('gets a frame that fits the asked for room', () => {
		const sizeFor = (query: string) => frameSizeWithin(new URLSearchParams(query));

		expect(sizeFor('')).toEqual({ width: 640, height: 360 });
		expect(sizeFor('maxwidth=320')).toEqual({ width: 320, height: 180 });
		expect(sizeFor('maxheight=180&maxwidth=nonsense')).toEqual({ width: 320, height: 180 });
	});
});
