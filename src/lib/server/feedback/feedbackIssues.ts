/** Feedback as issues of a repository on GitHub, which is the only place it is kept. */
import type { FeedbackEntry, FeedbackKind } from '#lib/shared/feedback.ts';
import { RequestError } from '../requestError';
import { issueText, type Feedback } from './feedbackInput';

export interface FeedbackSettings {
	/** As `owner/name`. */
	repository: string;
	token: string;
	apiUrl: string;
}

interface Issue {
	number: number;
	title: string;
	html_url: string;
	created_at: string;
	state: string;
	state_reason?: string | null;
	labels: (string | { name?: string })[];
	pull_request?: unknown;
}

/** Marks all issues that came through the form. Without it, one is no longer shown on the site. */
const feedbackLabel = 'feedback';
const plannedLabel = 'planned';
const mostShown = 100;
const freshMilliseconds = 5 * 60_000;
const timeoutMilliseconds = 10_000;

function labelsOf({ labels }: Issue): (string | undefined)[] {
	return labels.map((label) => {
		if (typeof label === 'string') return label;
		return label.name;
	});
}

function stateOf(issue: Issue): FeedbackEntry['state'] {
	if (issue.state === 'closed') return 'done';
	if (labelsOf(issue).includes(plannedLabel)) return 'planned';
	return 'open';
}

function entryOf(issue: Issue): FeedbackEntry {
	let kind: FeedbackKind = 'suggestion';
	if (labelsOf(issue).includes('problem')) kind = 'problem';
	return {
		number: issue.number,
		title: issue.title,
		kind,
		state: stateOf(issue),
		address: issue.html_url,
		createdAt: issue.created_at
	};
}

/** Closing one as "not planned" or "duplicate" takes it off the site. */
function isShown(issue: Issue): boolean {
	if (issue.pull_request !== undefined) return false;
	return issue.state === 'open' || issue.state_reason === 'completed';
}

export class FeedbackIssues {
	private entries: FeedbackEntry[] = [];
	private freshUntil = 0;

	constructor(
		private readonly settings: FeedbackSettings,
		private readonly request: typeof fetch = fetch
	) {}

	/** Returns the address of the new issue. */
	async create(feedback: Feedback): Promise<string> {
		let issue: Issue;
		try {
			issue = (await this.call('issues', {
				method: 'POST',
				body: JSON.stringify({
					title: feedback.title,
					body: issueText(feedback),
					labels: [feedbackLabel, feedback.kind]
				})
			})) as Issue;
		} catch (error) {
			console.error('Feedback did not reach GitHub', error);
			throw new RequestError(502, 'GitHub does not answer right now. Please try again later.');
		}
		const entry = entryOf(issue);
		this.entries = [entry, ...this.entries];
		return entry.address;
	}

	/** The newest first. What was read last if GitHub does not answer. */
	async list(now: number = Date.now()): Promise<FeedbackEntry[]> {
		if (now < this.freshUntil) return this.entries;
		// Set first, so that visitors who come meanwhile do not ask GitHub too
		this.freshUntil = now + freshMilliseconds;
		try {
			const query = `labels=${feedbackLabel}&state=all&per_page=${mostShown}`;
			const issues = (await this.call(`issues?${query}`)) as Issue[];
			this.entries = issues.filter(isShown).map(entryOf);
		} catch (error) {
			console.error('The feedback could not be read from GitHub', error);
		}
		return this.entries;
	}

	private async call(path: string, options: RequestInit = {}): Promise<unknown> {
		const { apiUrl, repository, token } = this.settings;
		const response = await this.request(`${apiUrl}/repos/${repository}/${path}`, {
			...options,
			headers: {
				accept: 'application/vnd.github+json',
				authorization: `Bearer ${token}`,
				'content-type': 'application/json',
				'user-agent': 'feedback-form',
				'x-github-api-version': '2022-11-28'
			},
			signal: AbortSignal.timeout(timeoutMilliseconds)
		});
		if (!response.ok) {
			throw new Error(`GitHub answered with ${response.status}`);
		}
		return response.json();
	}
}
