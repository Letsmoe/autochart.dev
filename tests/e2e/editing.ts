/** What the tests of the editor share. */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { readLevel, type Level } from '../../src/lib/level/index.ts';

/** The side panel remembers its tab, and pressing the icon of the open one would close it. */
export async function openTab(page: Page, name: string): Promise<void> {
	const tab = page.getByRole('tab', { name });
	await expect(tab).toBeVisible();
	if ((await tab.getAttribute('aria-selected')) === 'true') return;
	await tab.click();
}

/** The parts of a panel are folded away at first, and the browser remembers which ones are open. */
export async function unfold(page: Page, name: string | RegExp): Promise<void> {
	const details = page.getByRole('region', { name }).locator('> details');
	await expect(details).toBeVisible();
	if ((await details.getAttribute('open')) === null) await details.locator('> summary').click();
	await expect(details).toHaveAttribute('open');
}

/** So that neither the welcome, the first tour nor the headset reminder lies over what a test uses. */
export async function skipIntroductions(target: Page | BrowserContext): Promise<void> {
	await target.addInitScript(() => {
		localStorage.setItem('editor-welcome-seen', 'yes');
		localStorage.setItem('editor-tutorial-seen', 'yes');
		localStorage.setItem('editor-headset-seen', 'yes');
	});
}

/** A song with a clear beat of 120 a minute and a tune over it. */
export function testSong(path: string): void {
	const kick = 'sin(2*PI*55*t)*exp(-30*mod(t,0.5))';
	const hat = '0.3*(random(0)*2-1)*exp(-60*mod(t+0.25,0.5))';
	const tune = '0.2*sin(2*PI*(220+55*mod(floor(t*2),4))*t)';
	execFileSync('ffmpeg', [
		...['-v', 'error', '-y', '-f', 'lavfi'],
		...['-i', `aevalsrc='${kick}+${hat}+${tune}':s=44100:d=20`],
		...['-metadata', 'comment=private note', path]
	]);
}

export async function downloadedLevel(page: Page): Promise<Level> {
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download' }).click();
	const archive = await readFile(await (await download).path());
	return readLevel(new Uint8Array(archive));
}

export async function noteCount(page: Page): Promise<number> {
	const level = await downloadedLevel(page);
	return level.difficulties[0].beatmap.notes.length;
}
