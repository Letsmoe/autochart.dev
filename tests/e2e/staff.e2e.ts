import { grantAdmin, joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';

test('give somebody limited rights and take them back', async ({ newContext }) => {
	test.setTimeout(60_000);
	const run = Date.now().toString(36);
	const helperName = `Helper ${run}`;
	const helper = await (await newContext()).newPage();
	const admin = await (await newContext()).newPage();

	await joinAndConfirm(helper, helperName, `helper-${run}@example.org`);
	await joinAndConfirm(admin, `Boss ${run}`, `boss-${run}@example.org`);
	await grantAdmin(`boss-${run}@example.org`);
	const role = admin.getByRole('region', { name: 'Role' });

	await test.step('the admin gives limited rights', async () => {
		await admin.goto(`/admin/accounts?search=${encodeURIComponent(helperName)}`);
		await admin.getByRole('link', { name: helperName }).click();
		await role.getByLabel('What this account may do').selectOption({ label: 'Limited rights' });
		await role.getByText('Reports', { exact: true }).click();
		await role.getByText('Levels', { exact: true }).click();
		await role.getByRole('button', { name: 'Save role' }).click();
		await expect(admin.getByText('Saved.')).toBeVisible();

		await admin.getByRole('navigation', { name: 'Admin' }).getByText('Team').click();
		const member = admin.getByRole('link', { name: helperName });
		await expect(member).toContainText('Limited rights');
		await expect(member).toContainText('Levels');
	});

	await test.step('the moderator sees their areas only', async () => {
		await helper.goto('/');
		await helper.getByRole('link', { name: 'Admin', exact: true }).click();
		const sections = helper.getByRole('navigation', { name: 'Admin', exact: true });
		await expect(sections.getByRole('link')).toHaveText(['Overview', 'Reports', 'Levels']);
		await expect(helper.getByText('New accounts')).toHaveCount(0);
		await expect(helper.getByText('Last decisions')).toHaveCount(0);
		expect((await helper.request.get('/admin/reports')).status()).toBe(200);
		for (const path of ['/takedowns', '/songs', '/accounts', '/log', '/team']) {
			expect((await helper.request.get(`/admin${path}`)).status()).toBe(404);
		}
	});

	await test.step('the admin takes them back, which applies at once', async () => {
		await admin.getByRole('link', { name: helperName }).click();
		await role.getByLabel('What this account may do').selectOption({ label: 'Ordinary account' });
		const saved = admin.waitForResponse((response) => response.url().endsWith('?/role'));
		await role.getByRole('button', { name: 'Save role' }).click();
		expect((await saved).ok()).toBe(true);

		expect((await helper.request.get('/admin')).status()).toBe(404);
		await helper.goto('/');
		await expect(helper.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
	});

	await test.step('a full admin is made only after confirming', async () => {
		await role.getByLabel('What this account may do').selectOption({ label: 'Full admin' });
		await role.getByRole('button', { name: 'Make full admin…' }).click();
		const dialog = admin.getByRole('dialog', { name: `Make ${helperName} a full admin?` });
		await dialog.getByRole('button', { name: 'Make full admin' }).click();
		await expect(dialog).toBeHidden();
		await expect.poll(async () => (await helper.request.get('/admin/team')).status()).toBe(200);
	});
});
