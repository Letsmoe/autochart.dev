import { expect, test } from '../support/browserTest';

test('finish a lesson: watch, fix what the check finds, fill in and pass', async ({ page }) => {
	const problems: string[] = [];
	page.on('pageerror', (error) => problems.push(error.message));

	await page.goto('/learn');
	await page.getByRole('link', { name: 'Start: Hit the beat' }).click();
	await expect(page.getByText('This is a note, and the player cuts it')).toBeVisible();
	await page.getByRole('button', { name: 'Your turn' }).click();

	await page.getByRole('button', { name: 'Check' }).click();
	const findings = page.getByRole('list', { name: 'To change' });
	await expect(findings).toContainText('There is no drum at beat 6.5.');

	const cell = page.getByRole('button', { name: /^Column 3, row 1/ });
	for (const beat of ['6.5', '7.5', '9.5']) {
		await page
			.getByRole('button', { name: `Go to beat ${beat}`, exact: true })
			.first()
			.click();
		const stray = page.getByRole('button', { name: /^Column \d, row 1: (red|blue) note$/ });
		await stray.click({ button: 'right' });
		await expect(stray).toHaveCount(0);
	}
	for (const beat of [6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]) {
		await page.getByRole('button', { name: `Go to beat ${beat}`, exact: true }).click();
		await expect(cell).toHaveAccessibleName('Column 3, row 1: empty');
		await cell.click();
		await expect(cell).not.toHaveAccessibleName('Column 3, row 1: empty');
	}

	await page.getByRole('button', { name: 'Check' }).click();
	await expect(page.getByText('That works.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Next lesson' })).toBeHidden();
	await expect(page.getByRole('link', { name: 'Next lesson' })).toBeVisible();

	await page.getByRole('link', { name: 'All lessons' }).click();
	await expect(page.getByRole('link', { name: 'Again: Hit the beat' })).toBeVisible();
	expect(problems).toEqual([]);
});

test('the last step opens a song of one’s own in the editor', async ({ page }) => {
	await page.goto('/learn');
	await page.getByRole('button', { name: 'Map a song' }).click();
	await page.getByRole('button', { name: "Let's go" }).click();
	await expect(page.getByRole('heading', { name: 'Your Turn' })).toBeVisible();
});
