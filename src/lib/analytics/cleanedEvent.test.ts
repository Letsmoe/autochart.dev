import { describe, expect, it } from 'vitest';
import { cleanedEvent, pagePattern } from './cleanedEvent';

const origin = 'https://levels.example.org';

describe('pagePattern', () => {
	it('tells the kind of page without what is in its address', () => {
		expect(pagePattern('/(site)/levels/[id]')).toBe('/levels/[id]');
		expect(pagePattern('/(site)')).toBe('/');
		expect(pagePattern(null)).toBe('/unknown');
	});
});

describe('cleanedEvent', () => {
	it('leaves no ids, tokens, searches or titles in an event', () => {
		const event = {
			event: '$pageview',
			properties: {
				$current_url: `${origin}/reset-password?token=secret`,
				$pathname: '/reset-password',
				$prev_pageview_pathname: '/levels/secret',
				$referrer: 'https://www.example.com/search?q=secret',
				$referring_domain: 'www.example.com',
				title: 'secret · AutoChart',
				$browser: 'Firefox',
				seconds: 12
			}
		};
		const cleaned = cleanedEvent(event, '/reset-password', origin);
		expect(cleaned).toEqual({
			event: '$pageview',
			properties: {
				$current_url: `${origin}/reset-password`,
				$pathname: '/reset-password',
				$referrer: 'https://www.example.com',
				$referring_domain: 'www.example.com',
				$browser: 'Firefox',
				seconds: 12
			}
		});
	});
});
