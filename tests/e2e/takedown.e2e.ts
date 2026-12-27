import { grantAdmin, joinAndConfirm, mailedLink } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { publishLevel } from '../support/publishing';
import { skipIntroductions } from './editing';

test('take a level down with a notice, answer it and reject it', async ({ newContext }) => {
	test.setTimeout(90_000);
	const run = Date.now().toString(36);
	const title = `Glass Harbour ${run}`;
	const holder = `holder-${run}@example.org`;
	const authorAddress = `maker-${run}@example.org`;
	const author = await (await newContext()).newPage();
	const sender = await (await newContext()).newPage();
	const operator = await (await newContext()).newPage();

	await skipIntroductions(author);
	await joinAndConfirm(author, 'Maker', authorAddress);
	const levelPath = await publishLevel(author, title);

	await test.step('send and confirm a notice without an account', async () => {
		await sender.goto(`/takedowns/new?level=${levelPath.split('/').at(-1)}`);
		await sender.getByLabel('Which work is used').fill('My song');
		await sender.getByLabel('Why the use is not allowed').fill('No licence was given.');
		await sender.getByLabel('Full name').fill('Rights Holder');
		await sender.getByLabel('Postal address').fill('2 Example Road, Sampletown');
		await sender.getByLabel('Country').fill('Germany');
		await sender.getByLabel('Mail address').fill(holder);
		for (const statement of await sender.getByRole('checkbox').all()) {
			await statement.check();
		}
		await sender.getByLabel('Signature').fill('Rights Holder');
		await sender.getByRole('button', { name: 'Send notice' }).click();
		await expect(sender.getByText('Check your mail')).toBeVisible();

		await sender.goto(await mailedLink(holder));
		await sender.getByRole('button', { name: 'Confirm notice' }).click();
		await expect(sender.getByText('Your notice is confirmed')).toBeVisible();
		expect((await sender.goto(levelPath))?.status()).toBe(404);
	});

	await test.step('the author can go on editing, but not publish the song', async () => {
		await author.goto('/editor');
		await author.getByRole('link', { name: 'Edit the charts' }).click();
		await expect(author.getByRole('heading', { name: 'Add the song' })).toBeVisible();

		await author.goto('/publish');
		await author.getByLabel('Level file').setInputFiles({
			name: 'level.zip',
			mimeType: 'application/zip',
			buffer: Buffer.from(createLevelUpload({ songName: title }))
		});
		await expect(author.getByText('This level cannot be published.')).toBeVisible();
		await expect(author.getByRole('button', { name: 'Publish' })).toBeDisabled();
	});

	await test.step('send a counter-notice from the mailed link', async () => {
		await expect.poll(() => mailedLink(authorAddress)).toContain('/takedowns/');
		await author.goto(await mailedLink(authorAddress));
		await author.getByLabel('Full name').fill('Level Maker');
		await author.getByLabel('Postal address').fill('1 Example Road, Sampletown');
		await author.getByLabel('Telephone').fill('+00 000 000');
		for (const statement of await author.getByRole('checkbox').all()) {
			await statement.check();
		}
		await author.getByLabel('Signature').fill('Level Maker');
		await author.getByRole('button', { name: 'Send counter-notice' }).click();
		await expect(author.getByText('Your counter-notice was sent')).toBeVisible();
	});

	await test.step('the operator rejects the notice', async () => {
		const operatorAddress = `operator-${run}@example.org`;
		await joinAndConfirm(operator, 'Operator', operatorAddress);
		await grantAdmin(operatorAddress);
		await operator.goto('/admin/takedowns');
		const notice = operator.getByRole('listitem').filter({ hasText: title });
		await notice.getByRole('button', { name: 'Reject notice and restore' }).click();
		await expect(notice.getByText('Rejected by the operator')).toBeVisible();

		expect((await sender.goto(levelPath))?.status()).toBe(200);
	});
});
