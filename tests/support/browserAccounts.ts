/** Accounts for Playwright tests, made through the site's pages with mails read from Mailpit. */
import { execFile } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { promisify } from 'node:util';
import { expect, type Page } from '@playwright/test';

export const password = 'correct horse battery';

interface MailSummary {
	ID: string;
}

export async function newestMailText(recipient: string): Promise<string | undefined> {
	const search = new URL('/api/v1/search', process.env.MAILPIT_URL);
	search.searchParams.set('query', `to:${recipient}`);
	const found = (await (await fetch(search)).json()) as { messages: MailSummary[] };
	if (found.messages.length === 0) return undefined;
	const message = new URL(`/api/v1/message/${found.messages[0].ID}`, process.env.MAILPIT_URL);
	const body = (await (await fetch(message)).json()) as { Text: string };
	return body.Text;
}

export async function mailedLink(recipient: string): Promise<string> {
	await expect.poll(() => newestMailText(recipient)).toBeDefined();
	const link = (await newestMailText(recipient))?.match(/http\S+/)?.[0];
	if (!link) throw new Error('The mail holds no link');
	return link;
}

/** From the block of IPv6 addresses that is set aside for documentation. */
function randomAddress(): string {
	const part = () => randomInt(1, 0x10000).toString(16);
	return `2001:db8:${part()}:${part()}::1`;
}

/**
 * Signs up, follows the mailed link and ends up signed in. The page gets a network address of its own, since
 * sign-ups are limited for each.
 */
export async function joinAndConfirm(page: Page, name: string, email: string) {
	await page.setExtraHTTPHeaders({ 'cf-connecting-ip': randomAddress() });
	await page.goto('/sign-up');
	await page.getByLabel('Display name').fill(name);
	await page.getByLabel('Mail address').fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByLabel('Repeat password').fill(password);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByText('Check your inbox')).toBeVisible();

	await page.goto(await mailedLink(email));
	await expect(page.getByText('Your mail address is confirmed.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

export async function grantAdmin(email: string) {
	const serverEnvironment = JSON.parse(String(process.env.E2E_SERVER_ENVIRONMENT)) as object;
	await promisify(execFile)('node', ['server/grantAdmin.js', email], {
		env: { ...process.env, ...serverEnvironment }
	});
}
