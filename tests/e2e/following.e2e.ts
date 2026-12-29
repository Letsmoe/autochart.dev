import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { publishLevel } from '../support/publishing';

test('follow a mapper and hear of a new level', async ({ newContext }, testInfo) => {
	test.setTimeout(120_000);
	const run = Date.now().toString(36);
	const mapperName = `Mapper ${run}`;
	const viewport = { width: 1440, height: 900 };
	const mapper = await (await newContext({ viewport })).newPage();
	const follower = await (await newContext({ viewport })).newPage();
	await joinAndConfirm(mapper, mapperName, `mapper-${run}@example.org`);
	await joinAndConfirm(follower, `Fan ${run}`, `fan-${run}@example.org`);
	const firstPath = await publishLevel(mapper, `First ${run}`);
	const bell = follower.getByRole('button', { name: /^Notifications/ });
	const picture = (name: string) =>
		follower.screenshot({ path: testInfo.outputPath(`${name}.png`), animations: 'disabled' });

	await test.step('follow from the level page', async () => {
		await follower.goto(firstPath);
		await follower.getByRole('button', { name: `Follow ${mapperName}` }).click();
		const stop = follower.getByRole('button', { name: `Stop following ${mapperName}` });
		await expect(stop).toBeVisible();
		await picture('level');
		await follower.getByRole('main').getByRole('link', { name: mapperName }).click();
		await expect(follower.getByText('1 follower')).toBeVisible();
		await picture('profile');
	});

	await test.step('a new level rings the bell', async () => {
		await publishLevel(mapper, `Second ${run}`);
		await publishLevel(mapper, `Third ${run}`);
		await follower.goto('/');
		await expect(bell).toHaveAccessibleName('Notifications, 1 unread');
		await bell.click();
		const entry = follower.getByTestId('notification');
		await expect(entry).toContainText('published 2 new levels');
		await expect(entry.getByRole('link', { name: `Third ${run}` })).toBeVisible();
		await picture('notifications');
		await follower.getByRole('button', { name: 'Mark all as read' }).click();
		await expect(bell).toHaveAccessibleName('Notifications');
	});

	await test.step('stop following', async () => {
		await follower.getByRole('link', { name: 'Mappers you follow' }).click();
		await expect(follower.getByText('3 levels')).toBeVisible();
		await picture('following');
		await follower.getByRole('button', { name: `Stop following ${mapperName}` }).click();
		await expect(follower.getByText('You follow nobody yet.')).toBeVisible();
	});
});
