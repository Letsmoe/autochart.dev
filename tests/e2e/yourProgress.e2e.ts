import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { linkHeadset, play } from '../support/headsetPlay';
import { createLevelUpload } from '../support/levelFixture';
import { publishLevel } from '../support/publishing';

const consentLabel = /Send my plays of levels from this site/;
const playsNeeded = 5;

test('shows a player their progress once they allow it, and nobody else', async ({
	newContext
}) => {
	test.setTimeout(240_000);
	const run = Date.now().toString(36);
	const title = `Progress ${run}`;
	const author = await (await newContext()).newPage();
	const page = await (await newContext()).newPage();
	await joinAndConfirm(author, `Maker ${run}`, `maker-${run}@example.org`);
	const upload = createLevelUpload({ songName: title, noteCount: 12 });
	const levelPath = await publishLevel(author, title, '', upload);
	await joinAndConfirm(page, `Climber ${run}`, `climber-${run}@example.org`);
	const headers = await linkHeadset(page);

	await test.step('the page is reached from the own profile and asks first', async () => {
		await page
			.getByRole('navigation', { name: 'Main' })
			.getByRole('link', { name: `Climber ${run}` })
			.click();
		await page.getByRole('link', { name: 'Your progress' }).click();
		await page.getByLabel(consentLabel).check();
		await page.getByRole('button', { name: 'Take part' }).click();
		await page.getByRole('button', { name: 'Allow' }).click();
		await expect(page.getByText(`${playsNeeded} more plays`)).toBeVisible();
	});

	await test.step('a few plays fill it', async () => {
		for (let seed = 1; seed <= playsNeeded; seed++) {
			await play({ page, headers }, levelPath, { seed });
		}
		await page.goto('/progress');
		for (const name of ['Accuracy', 'Left and right hand', 'Notes per second', 'Stars']) {
			await expect(page.getByRole('img', { name: `${name} per week` })).toBeVisible();
		}
		await page.getByRole('link', { name: '4 weeks' }).click();
		await expect(page.getByRole('link', { name: '4 weeks' })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await page.getByRole('img', { name: 'Left and right hand per week' }).press('ArrowLeft');
		await expect(page.getByText(/^Week of \d/)).toBeVisible();
	});

	await test.step('another player sees only their own', async () => {
		await author.goto('/progress');
		await expect(author.getByLabel(consentLabel)).toBeVisible();
		await expect(author.getByRole('img', { name: 'Accuracy per week' })).toHaveCount(0);
		const stranger = await (await newContext()).newPage();
		await stranger.goto('/progress');
		await expect(stranger).toHaveURL(/\/sign-in/);
	});

	await test.step('stopping it hides it again', async () => {
		await page.goto('/settings/rankings');
		await page
			.getByRole('region', { name: 'Your progress' })
			.getByRole('button', { name: 'Stop' })
			.click();
		await page.goto('/progress');
		await expect(page.getByRole('button', { name: 'Allow' })).toBeVisible();
		await expect(page.getByRole('img', { name: 'Accuracy per week' })).toHaveCount(0);
	});
});
