import type { BrowserContext, Page } from '@playwright/test';
import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { noteCount, skipIntroductions } from './editing';

const songName = 'Made Together';

async function joinSite(context: BrowserContext, name: string): Promise<Page> {
	await skipIntroductions(context);
	const page = await context.newPage();
	const run = Date.now().toString(36);
	await joinAndConfirm(page, name, `${name.toLowerCase()}-${run}@example.org`);
	return page;
}

/** How many browser tabs have left changes in the browser that the server does not have. */
function keptChanges(page: Page): Promise<number> {
	return page.evaluate(
		() =>
			new Promise<number>((resolve, reject) => {
				const opening = indexedDB.open('autochart-unsent-changes');
				opening.onerror = () => reject(new Error('There is no such database'));
				opening.onsuccess = () => {
					const count = opening.result.transaction('changes').objectStore('changes').count();
					count.onsuccess = () => resolve(count.result);
				};
			})
	);
}

function place(page: Page, column: number): Promise<void> {
	return page.getByRole('button', { name: `Column ${column}, row 3: empty` }).click();
}

test('two people edit a level at the same time, also through a lost connection', async ({
	newContext
}) => {
	test.setTimeout(120_000);
	const [ownerContext, guestContext] = [await newContext(), await newContext()];
	const owner = await joinSite(ownerContext, 'Olivia');
	let guest = await joinSite(guestContext, 'Gustav');
	let link = '';

	await test.step('the owner makes an invite link', async () => {
		await owner.goto('/editor');
		await owner.getByLabel('Song or level zip').setInputFiles({
			name: 'level.zip',
			mimeType: 'application/zip',
			buffer: Buffer.from(createLevelUpload({ songName }))
		});
		await owner.getByRole('button', { name: 'Edit together' }).click();
		await owner.getByRole('button', { name: 'Create an invite link' }).click();
		link = await owner.getByLabel('Anyone with this link can edit').inputValue();
		await owner.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
		await expect(owner.getByText('Saved', { exact: true })).toBeVisible();
	});

	await test.step('the guest accepts it', async () => {
		await guest.goto(link);
		await expect(guest.getByRole('dialog')).toContainText(
			`Olivia invites you to edit “${songName}”`
		);
		await guest.getByRole('button', { name: 'Join' }).click();
		await expect(guest.getByRole('button', { name: 'Go to Olivia' })).toBeVisible();
		await expect(owner.getByRole('button', { name: 'Go to Gustav' })).toBeVisible();
		await expect(guest.getByRole('button', { name: 'Publish' })).toBeHidden();
	});

	await test.step('both see what the other does, and undo only their own', async () => {
		await place(owner, 1);
		await expect(guest.getByRole('button', { name: 'Column 1, row 3: empty' })).toBeHidden();
		await place(guest, 2);
		await expect(owner.getByRole('button', { name: 'Column 2, row 3: empty' })).toBeHidden();
		await owner.getByRole('button', { name: 'Undo' }).click();
		await expect(guest.getByRole('button', { name: 'Column 1, row 3: empty' })).toBeVisible();
		await expect(guest.getByRole('button', { name: 'Column 2, row 3: empty' })).toBeHidden();
		await expect(owner.getByRole('button', { name: 'Undo' })).toBeDisabled();
		expect(await noteCount(owner)).toBe(41);
	});

	await test.step('work goes on without a connection', async () => {
		await guestContext.setOffline(true);
		await place(guest, 3);
		await place(owner, 4);
		await expect(owner.getByRole('button', { name: 'Column 3, row 3: empty' })).toBeVisible();
		await guestContext.setOffline(false);
		await expect(owner.getByRole('button', { name: 'Column 3, row 3: empty' })).toBeHidden({
			timeout: 30_000
		});
		await expect(guest.getByRole('button', { name: 'Column 4, row 3: empty' })).toBeHidden({
			timeout: 30_000
		});
		expect(await noteCount(guest)).toBe(43);
		expect(await noteCount(owner)).toBe(43);
	});

	await test.step('what was done before the browser closed without a connection is not lost', async () => {
		await guestContext.setOffline(true);
		await guest.getByRole('button', { name: 'Column 1, row 2: empty' }).click();
		await expect(guest.getByText('No connection, saved in this browser')).toBeVisible();
		await expect.poll(() => keptChanges(guest)).toBe(1);
		await guest.close();
		await guestContext.setOffline(false);
		guest = await guestContext.newPage();
		await guest.goto('/editor');
		await guest.getByRole('link', { name: songName }).click();
		await expect(owner.getByRole('button', { name: 'Column 1, row 2: empty' })).toBeHidden();
		expect(await noteCount(guest)).toBe(44);
	});

	await test.step('the guest agrees to be named and finds the level in the list', async () => {
		await guest.getByRole('button', { name: 'Edit together' }).click();
		await guest.getByText('Name me as a mapper').click();
		await expect(guest.getByLabel('Name me as a mapper')).toBeChecked();
		await guest.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
		await guest.getByRole('button', { name: 'Close', exact: true }).click();
		await expect(guest.getByRole('link', { name: songName })).toContainText('44 notes');
		await expect(guest.getByText('Shared by Olivia')).toBeAttached();
	});

	await test.step('the owner publishes it with both names', async () => {
		await owner.getByRole('button', { name: 'Publish' }).click();
		await expect(owner.getByLabel('Title')).toHaveValue(songName);
		await owner.getByLabel('Why you may share the song').selectOption('own');
		await owner.getByLabel('Visibility').selectOption('unlisted');
		await owner.getByLabel('I made the charts and may share this song').check();
		await owner.getByRole('button', { name: 'Publish' }).click();
		await expect(owner.getByRole('heading', { level: 1, name: songName })).toBeVisible();
		await expect(owner.getByRole('link', { name: 'Gustav' })).toBeVisible();
	});

	await test.step('the owner removes the guest while they have it open', async () => {
		await guest.getByRole('link', { name: songName }).click();
		await expect(guest.getByRole('button', { name: 'Edit together' })).toBeVisible();
		await owner.goto('/editor');
		await owner
			.getByRole('region', { name: 'Continue where you left off' })
			.getByRole('link', { name: songName })
			.click();
		await owner.getByRole('button', { name: 'Edit together' }).click();
		await owner.getByRole('button', { name: 'Remove Gustav' }).click();
		await expect(guest.getByText('You no longer edit this level.')).toBeVisible();
	});
});
