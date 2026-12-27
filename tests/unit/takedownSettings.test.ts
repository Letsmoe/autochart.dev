import { describe, expect, it, vi } from 'vitest';
import { cacheHeaders } from '#lib/server/levels/fileCaching.ts';
import { shownOperatorDetails } from '#lib/server/operator.ts';
import { readSettings } from '#lib/server/settings.ts';
import { createPurger } from '#lib/server/takedowns/cloudflare.ts';
import { readTakedownRules } from '#lib/server/takedowns/rules.ts';
import { addBusinessDays } from '#lib/server/takedowns/time.ts';

const environment = {
	ORIGIN: 'https://levels.example.org/',
	BETTER_AUTH_SECRET: 'test-secret-that-is-long-enough-for-the-check',
	SURREALDB_URL: 'unused',
	SURREALDB_NAMESPACE: 'unused',
	SURREALDB_DATABASE: 'unused',
	SURREALDB_USERNAME: 'unused',
	SURREALDB_PASSWORD: 'unused',
	SMTP_HOST: 'unused',
	MAIL_FROM: 'unused'
};

const operator = {
	OPERATOR_NAME: 'Operator',
	OPERATOR_ADDRESS: 'Address',
	OPERATOR_EMAIL: 'operator@example.org',
	OPERATOR_PHONE: '+00 000',
	AGENT_NAME: 'Agent',
	AGENT_ADDRESS: 'Address',
	AGENT_EMAIL: 'agent@example.org',
	AGENT_PHONE: '+00 000',
	MAIL_PROVIDER: 'Mail Company',
	TERMS_DATE: '1 January 2030'
};

describe('uploads', () => {
	it('stay off in production until every operator detail is set', () => {
		const production = { ...environment, NODE_ENV: 'production', DATA_DIRECTORY: 'unused' };

		expect(readSettings(production).uploadsEnabled).toBe(false);
		expect(readSettings({ ...production, ...operator, AGENT_PHONE: ' ' }).uploadsEnabled).toBe(
			false
		);
		expect(readSettings({ ...production, ...operator }).uploadsEnabled).toBe(true);
		expect(readSettings(environment).uploadsEnabled).toBe(true);
	});
});

describe('the details on the legal pages', () => {
	it('show the name of a variable that is not set', () => {
		const { operator: details } = readSettings({ ...environment, OPERATOR_NAME: 'Operator' });

		expect(shownOperatorDetails(details)).toMatchObject({
			name: 'Operator',
			address: '[OPERATOR_ADDRESS]'
		});
	});
});

describe('the page for donations', () => {
	const donationUrl = (address: string) =>
		readSettings({ ...environment, DONATION_URL: address }).donationUrl;

	it('is linked only when it is set, and has to be a safe address', () => {
		expect(donationUrl('')).toBeUndefined();
		expect(donationUrl('https://ko-fi.com/example')).toBe('https://ko-fi.com/example');
		expect(() => donationUrl('http://ko-fi.com/example')).toThrow('DONATION_URL');
	});
});

describe('deadlines', () => {
	it('count business days without weekends and holidays', () => {
		const friday = new Date('2030-01-04T12:00:00Z');

		expect(addBusinessDays(friday, 1, []).toISOString()).toBe('2030-01-07T12:00:00.000Z');
		expect(addBusinessDays(friday, 1, ['2030-01-07']).toISOString()).toBe(
			'2030-01-08T12:00:00.000Z'
		);
	});

	it('refuse a return outside what the law allows', () => {
		expect(() => readTakedownRules({ TAKEDOWN_RESTORE_BUSINESS_DAYS: '9' })).toThrow();
		expect(() => readTakedownRules({ TAKEDOWN_RESTORE_BUSINESS_DAYS: '15' })).toThrow();
	});

	it('refuse to delete records that still count', () => {
		expect(() => readTakedownRules({ TAKEDOWN_RECORD_YEARS: '0' })).toThrow('RECORD_YEARS');
		expect(() => readTakedownRules({ TAKEDOWN_UNCONFIRMED_DAYS: '1' })).toThrow('UNCONFIRMED');
	});
});

describe('Cloudflare', () => {
	it('is asked to purge thirty addresses at a time', async () => {
		const request = vi.fn<typeof fetch>(() => Promise.resolve(new Response('{}')));
		const urls = Array.from({ length: 31 }, (_, index) => `https://levels.example.org/${index}`);

		await createPurger({ apiToken: 'token', zoneId: 'zone' }, request).purge(urls);

		expect(request).toHaveBeenCalledTimes(2);
	});

	it('reports a refused purge, so that it is tried again', async () => {
		const request = () => Promise.resolve(new Response('', { status: 403 }));
		const purger = createPurger({ apiToken: 'token', zoneId: 'zone' }, request);

		await expect(purger.purge(['https://levels.example.org/1'])).rejects.toThrow('403');
	});

	it('keeps files only briefly when it cannot be purged', () => {
		expect(cacheHeaders(false)).toEqual({ 'Cache-Control': 'public, max-age=300' });
	});
});
