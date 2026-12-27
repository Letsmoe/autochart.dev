import { grantAdmin, joinAndConfirm, newestMailText } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { tinyPng } from '../support/levelFixture';
import { publishLevel } from '../support/publishing';

test('edit a profile, and others see it', async ({ newContext }) => {
	test.setTimeout(90_000);
	const run = Date.now().toString(36);
	const name = `Painter ${run}`;
	const title = `Favourite ${run}`;
	const owner = await (await newContext()).newPage();
	const visitor = await (await newContext()).newPage();
	await joinAndConfirm(owner, name, `painter-${run}@example.org`);
	await publishLevel(owner, title);

	await owner.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click();
	await owner.getByRole('link', { name: 'Edit profile' }).click();

	await test.step('upload a picture, which is cropped in the browser', async () => {
		await expect(owner.getByLabel('Picture', { exact: true })).toBeEnabled();
		await owner.getByLabel('Picture', { exact: true }).setInputFiles({
			name: 'me.png',
			mimeType: 'image/png',
			buffer: Buffer.from(tinyPng())
		});
		await owner.getByRole('button', { name: 'Save picture' }).click();
		await expect(owner.getByText('Your picture is saved.')).toBeVisible();
	});

	await test.step('choose the rest and save it', async () => {
		await owner.getByLabel('Bio').fill('I map <b>fast</b> songs.\nSay hello!');
		await owner.getByLabel('Favourite level').fill(title);
		const levels = owner.getByRole('list', { name: 'Levels to choose from' });
		await levels.getByRole('button', { name: title }).click();
		await owner.getByRole('button', { name: 'Choose saber' }).click();
		const own = owner.getByRole('region', { name: 'By AutoChart' });
		await own.getByRole('button').first().click();
		await owner.getByRole('button', { name: 'Profile colour' }).click();
		await owner.getByLabel('Code').fill('#ff7a00');
		await owner.getByLabel('Code').press('Enter');
		await owner.keyboard.press('Escape');
		const stages = owner.getByRole('radiogroup', { name: 'Stage behind your profile' });
		await stages.getByText('Nice', { exact: true }).click();
		await expect(stages.getByRole('radio', { name: 'Nice', exact: true })).toBeChecked();
		await owner.getByRole('button', { name: 'Save profile' }).click();
		await expect(owner.getByText('Saved. See your profile')).toBeVisible();
	});

	await owner.getByRole('link', { name: 'See your profile' }).click();
	await expect(owner).toHaveURL(/\/users\//);
	const profilePath = new URL(owner.url()).pathname;

	await test.step('a visitor sees all of it', async () => {
		await visitor.goto(profilePath);
		await expect(visitor.getByRole('heading', { level: 1, name })).toBeVisible();
		await expect(visitor.getByTestId('bio')).toHaveText('I map <b>fast</b> songs.\nSay hello!', {
			useInnerText: true
		});
		const favourites = visitor.getByRole('region', { name: 'Favourites' });
		await expect(favourites.getByRole('link', { name: title })).toBeVisible();
		await expect(favourites.getByRole('heading', { name: 'Saber' })).toBeVisible();
		await expect(visitor.getByRole('link', { name: 'Edit profile' })).toHaveCount(0);
		await expect(visitor.getByRole('link', { name: 'Report' })).toBeVisible();

		const picture = visitor.getByRole('main').locator('header img');
		const address = await picture.getAttribute('src');
		const response = await visitor.request.get(String(address));
		expect(response.headers()['content-type']).toBe('image/webp');
		expect(response.headers()['x-content-type-options']).toBe('nosniff');
	});

	await test.step('a long list of levels covers neither the header nor the footer', async () => {
		const levels = visitor.getByRole('region', { name: 'Levels', exact: true });
		await levels.evaluate((panel) => {
			panel.style.height = '100%';
		});
		for (const viewport of [
			{ width: 1236, height: 1064 },
			{ width: 1100, height: 640 },
			{ width: 2560, height: 1440 }
		]) {
			await visitor.setViewportSize(viewport);
			const header = (await visitor.getByRole('main').locator('header').boundingBox())!;
			const panel = (await levels.boundingBox())!;
			const footer = (await visitor.getByRole('contentinfo').boundingBox())!;
			expect(panel.y).toBeGreaterThan(header.y + header.height);
			expect(panel.y + panel.height).toBeLessThan(footer.y);
		}
	});

	await test.step('nobody else can change it', async () => {
		const origin = new URL(visitor.url()).origin;
		const attempt = await visitor.request.delete('/api/profile/picture', { headers: { origin } });
		expect(attempt.status()).toBe(401);
		await visitor.goto('/settings/profile');
		await expect(visitor).toHaveURL(/\/sign-in/);
	});
});

test('report a profile, whose bio a moderator removes', async ({ newContext }) => {
	test.setTimeout(90_000);
	const run = Date.now().toString(36);
	const name = `Rude ${run}`;
	const address = `rude-${run}@example.org`;
	const owner = await (await newContext()).newPage();
	const visitor = await (await newContext()).newPage();
	const admin = await (await newContext()).newPage();
	await joinAndConfirm(owner, name, address);
	await owner.goto('/settings/profile');
	await expect(owner.getByLabel('Picture', { exact: true })).toBeEnabled();
	await owner.getByLabel('Picture', { exact: true }).setInputFiles({
		name: 'me.png',
		mimeType: 'image/png',
		buffer: Buffer.from(tinyPng())
	});
	await owner.getByRole('button', { name: 'Save picture' }).click();
	await expect(owner.getByText('Your picture is saved.')).toBeVisible();
	await owner.getByLabel('Bio').fill(`Nasty words ${run}`);
	await owner.getByRole('button', { name: 'Save profile' }).click();
	await owner.getByRole('link', { name: 'See your profile' }).click();
	await expect(owner).toHaveURL(/\/users\//);
	const profilePath = new URL(owner.url()).pathname;

	await visitor.goto(profilePath);
	await visitor.getByRole('link', { name: 'Report' }).click();
	await visitor.getByLabel('Reason').selectOption('offensive');
	await visitor.getByLabel('Details').fill('Look at the bio');
	await visitor.getByRole('button', { name: 'Send report' }).click();
	await expect(visitor.getByText('Thank you.')).toBeVisible();

	await joinAndConfirm(admin, 'Admin', `profile-admin-${run}@example.org`);
	await grantAdmin(`profile-admin-${run}@example.org`);
	await admin.goto('/admin/reports');
	const report = admin.getByRole('listitem').filter({ hasText: name });
	await report.getByLabel('Reason, mailed to the owner').fill('No insults');
	await report.getByRole('button', { name: 'Remove bio' }).click();
	await expect(report).toHaveCount(0);

	await expect.poll(() => newestMailText(address)).toContain('No insults');
	await visitor.goto(profilePath);
	await expect(visitor.getByRole('heading', { level: 1, name })).toBeVisible();
	await expect(visitor.getByText(`Nasty words ${run}`)).toHaveCount(0);

	await test.step('the moderator removes the picture and stops featuring', async () => {
		const picture = visitor.getByRole('main').locator('header img');
		await expect(picture).toHaveCount(1);
		await admin.goto(profilePath.replace('/users/', '/admin/accounts/'));
		const section = admin.getByRole('region', { name: 'Profile' });
		const reasons = section.getByLabel('Reason, mailed to the owner');
		await reasons.first().fill('Not your picture');
		await section.getByRole('button', { name: 'Remove picture' }).click();
		await expect(section.locator('img')).toHaveCount(0);
		await reasons.last().fill('No featuring');
		await section.getByRole('button', { name: 'Hide from featured' }).click();
		await expect(section.getByText('Kept off the featured players.')).toBeVisible();

		await expect.poll(() => newestMailText(address)).toContain('No featuring');
		await visitor.goto(profilePath);
		await expect(picture).toHaveCount(0);
	});
});
