import { describe, expect, it } from 'vitest';
import { bellLabel, followerLabel, levelLabel, publishedLabel, unreadBadge } from './following';

describe('following labels', () => {
	it('count followers and levels in the singular and plural', () => {
		expect(followerLabel(0)).toBe('0 followers');
		expect(followerLabel(1)).toBe('1 follower');
		expect(followerLabel(1200)).toBe('1,200 followers');
		expect(levelLabel(1)).toBe('1 level');
	});

	it('say how many levels were published', () => {
		expect(publishedLabel(1)).toBe('published a new level');
		expect(publishedLabel(5)).toBe('published 5 new levels');
	});

	it('number the bell only when there is something new', () => {
		expect(unreadBadge(0)).toBe('');
		expect(unreadBadge(3)).toBe('3');
		expect(unreadBadge(100)).toBe('99+');
		expect(bellLabel(0)).toBe('Notifications');
		expect(bellLabel(2)).toBe('Notifications, 2 unread');
	});
});
