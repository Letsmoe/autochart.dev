import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { publishLevel } from '../support/publishing';
import { skipIntroductions } from './editing';

test('remix a level and publish it with a link to the original', async ({ newContext }) => {
	test.setTimeout(90_000);
	const run = Date.now().toString(36);
	const title = `Original ${run}`;
	const author = await (await newContext()).newPage();
	const remixer = await (await newContext()).newPage();
	await skipIntroductions(remixer);
	await joinAndConfirm(author, 'Original Author', `original-${run}@example.org`);
	const originalPath = await publishLevel(author, title);
	await joinAndConfirm(remixer, 'Remixer', `remixer-${run}@example.org`);

	await remixer.goto(originalPath);
	await remixer.getByRole('button', { name: 'Remix' }).click();
	await expect(remixer).toHaveURL(/\/editor\?draft=/);
	await expect(remixer.getByRole('button', { name: 'Publish' })).toBeVisible();

	const progressId = new URL(remixer.url()).searchParams.get('draft');
	await remixer.goto(`/publish?draft=${progressId}`);
	await expect(remixer.getByRole('region', { name: 'Level preview' })).toBeVisible();
	await remixer.getByLabel('Title').fill(`Remixed ${run}`);
	await remixer.getByLabel('Why you may share the song').selectOption('ccBy4');
	await remixer.getByLabel('Link to the song').fill('https://songs.example.org/one');
	await remixer.getByLabel('I made the charts and may share this song').check();
	await remixer.getByRole('button', { name: 'Publish' }).click();

	await expect(remixer.getByText(`Remix of ${title} by Original Author`)).toBeVisible();
	await author.goto(originalPath);
	await expect(author.getByRole('region', { name: 'Remixes' })).toContainText(`Remixed ${run}`);
});
