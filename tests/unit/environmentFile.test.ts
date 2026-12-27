import { expect, it } from 'vitest';
import { environmentFile } from '../../tools/deploy/environmentFile.js';

it('holds only the variables meant for the site, without their prefix', () => {
	const environment = { SITE_ORIGIN: 'https://levels.example.org', PATH: '/usr/bin' };

	expect(environmentFile(environment)).toBe("ORIGIN='https://levels.example.org'\n");
});

it('leaves out what is not set', () => {
	expect(environmentFile({ SITE_POSTHOG_KEY: '', SITE_ORIGIN: 'a' })).toBe("ORIGIN='a'\n");
});

it('keeps dollar signs, drops a line break at the end and refuses what would end the quotes', () => {
	expect(environmentFile({ SITE_SMTP_PASSWORD: 'a$b#c\n' })).toBe("SMTP_PASSWORD='a$b#c'\n");
	expect(() => environmentFile({ SITE_SMTP_PASSWORD: "a'b" })).toThrow('SMTP_PASSWORD');
	expect(() => environmentFile({ SITE_SMTP_PASSWORD: 'a\nb' })).toThrow('SMTP_PASSWORD');
});
