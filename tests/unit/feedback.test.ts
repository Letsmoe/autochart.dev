import { describe, expect, it, vi } from 'vitest';
import { harmless, issueText, parseFeedback } from '#lib/server/feedback/feedbackInput.ts';
import { FeedbackIssues } from '#lib/server/feedback/feedbackIssues.ts';

const settings = { repository: 'owner/site', token: 'secret', apiUrl: 'https://api.example.org' };

function formOf(fields: Record<string, string>): FormData {
	const form = new FormData();
	Object.entries(fields).forEach(([name, value]) => form.set(name, value));
	return form;
}

const filled = { kind: 'problem', title: 'No  sound\n here', details: 'It is silent.' };

function issue(change: object = {}) {
	return {
		number: 7,
		title: 'No sound here',
		html_url: 'https://github.example.org/owner/site/issues/7',
		created_at: '2026-01-02T03:04:05Z',
		state: 'open',
		state_reason: null,
		labels: [{ name: 'feedback' }, { name: 'problem' }],
		...change
	};
}

function answering(body: unknown, status = 200) {
	return vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));
}

describe('parseFeedback', () => {
	it('reads the form, and the browser only if the visitor wants to tell', () => {
		const feedback = { kind: 'problem', title: 'No sound here', details: 'It is silent.' };
		expect(parseFeedback(formOf(filled), 'Firefox')).toEqual({ ...feedback, browser: undefined });
		const telling = formOf({ ...filled, tellBrowser: 'on' });
		expect(parseFeedback(telling, 'Firefox')).toEqual({ ...feedback, browser: 'Firefox' });
	});

	it('refuses what is missing or too long', () => {
		for (const change of [
			{ kind: 'constructor' },
			{ title: 'x' },
			{ title: 'x'.repeat(101) },
			{ details: ' ' },
			{ details: 'x'.repeat(4001) }
		]) {
			expect(() => parseFeedback(formOf({ ...filled, ...change }), null)).toThrow();
		}
	});
});

describe('issueText', () => {
	it('calls nobody, refers to nothing and loads nothing', () => {
		const text = harmless(
			'@somebody owner/other#12 GH-12 <img src=x> ![x](https://x.example) https://github.com/a/b/issues/1'
		);
		expect(text).not.toMatch(/@\w|#\d|GH-\d|<|!\[|\/github\.com/);
	});

	it('keeps the browser inside of its code', () => {
		const feedback = parseFeedback(formOf({ ...filled, tellBrowser: 'on' }), '`@somebody');
		expect(issueText(feedback)).toContain('Browser: `@somebody`');
	});
});

describe('FeedbackIssues', () => {
	it('writes an issue with labels and shows it at once', async () => {
		const request = answering(issue(), 201);
		const issues = new FeedbackIssues(settings, request);
		const address = await issues.create(parseFeedback(formOf(filled), null));
		expect(address).toBe(issue().html_url);

		const [url, options] = request.mock.calls[0];
		expect(url).toBe('https://api.example.org/repos/owner/site/issues');
		const sent = JSON.parse(options?.body as string) as { title: string; labels: string[] };
		expect(sent.title).toBe('No sound here');
		expect(sent.labels).toEqual(['feedback', 'problem']);
	});

	it('shows the state each issue has on GitHub, without the declined ones', async () => {
		const request = answering([
			issue(),
			issue({ number: 6, labels: ['feedback', 'suggestion', 'planned'] }),
			issue({ number: 5, state: 'closed', state_reason: 'completed' }),
			issue({ number: 4, state: 'closed', state_reason: 'not_planned' }),
			issue({ number: 3, pull_request: {} })
		]);
		const entries = await new FeedbackIssues(settings, request).list(0);
		expect(entries.map(({ number, kind, state }) => [number, kind, state])).toEqual([
			[7, 'problem', 'open'],
			[6, 'suggestion', 'planned'],
			[5, 'problem', 'done']
		]);
	});

	it('asks GitHub again only after a while, and keeps the last list if that fails', async () => {
		const request = answering([issue()]);
		const issues = new FeedbackIssues(settings, request);
		await issues.list(0);
		await issues.list(60_000);
		expect(request).toHaveBeenCalledTimes(1);

		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		request.mockResolvedValue(new Response('', { status: 500 }));
		expect(await issues.list(600_000)).toHaveLength(1);
		expect(request).toHaveBeenCalledTimes(2);
		await expect(issues.create(parseFeedback(formOf(filled), null))).rejects.toThrow(
			'GitHub does not answer'
		);
		log.mockRestore();
	});
});
