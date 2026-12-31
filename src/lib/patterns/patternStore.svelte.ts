/** The visitor's patterns: kept with the account, or in the browser for visitors without one. */
import { inviteToJoin, send } from '#lib/components/site/siteRequest.ts';
import { showToast } from '#lib/components/ui/index.ts';
import {
	asBorrowed,
	parseContent,
	parseName,
	patternLimits,
	type Pattern,
	type PatternContent,
	type SharedPattern
} from '#lib/shared/patterns.ts';

const storageKey = 'editor-patterns';
const path = '/api/patterns';

export interface PatternDetails {
	name: string;
	tags: string[];
	isPublic: boolean;
}

/** Leaves out entries that cannot be read. */
function storedPatterns(): Pattern[] {
	let entries: unknown;
	try {
		entries = JSON.parse(localStorage.getItem(storageKey) || '[]');
	} catch {
		return [];
	}
	if (!Array.isArray(entries)) return [];
	return (entries as Pattern[]).flatMap((entry) => {
		try {
			return [{ ...entry, name: parseName(entry.name), content: parseContent(entry.content) }];
		} catch {
			return [];
		}
	});
}

function localPattern(name: string, content: PatternContent, adoptedFrom?: string): Pattern {
	const id = `local-${crypto.randomUUID()}`;
	return {
		id,
		name,
		tags: [],
		content,
		isPublic: false,
		isAdopted: adoptedFrom !== undefined,
		adoptedFrom,
		moderation: 'visible'
	};
}

export class PatternStore {
	patterns = $state.raw<Pattern[]>([]);
	signedIn = $state(false);
	/** Resolves once the patterns are there. */
	readonly ready: Promise<void>;

	constructor() {
		this.ready = this.load().catch(() => showToast('Your patterns could not be loaded.', 'error'));
	}

	/** Whether it was saved. */
	async save(name: string, content: PatternContent): Promise<boolean> {
		await this.ready;
		if (!this.signedIn) return this.keep(localPattern(name, content));
		return this.receive(await send('POST', path, { name, content }));
	}

	/** Adds a copy of what somebody else shared. */
	async adopt(shared: SharedPattern): Promise<boolean> {
		await this.ready;
		const { id, name, content } = shared;
		if (!this.signedIn) return this.keep(localPattern(name, asBorrowed(content), id));
		return this.receive(await send('POST', `${path}/shared/${id}`));
	}

	async change(pattern: Pattern, details: PatternDetails): Promise<boolean> {
		if (!this.signedIn && details.isPublic) {
			inviteToJoin('Join to share your patterns.');
			return false;
		}
		if (!this.signedIn) {
			this.replace(pattern.id, { ...pattern, ...details });
			return true;
		}
		const response = await send('PUT', `${path}/${pattern.id}`, details);
		if (!response) return false;
		const { pattern: changed } = (await response.json()) as { pattern: Pattern };
		this.replace(pattern.id, changed);
		return true;
	}

	async remove(pattern: Pattern): Promise<void> {
		if (this.signedIn && !(await send('DELETE', `${path}/${pattern.id}`))) return;
		this.patterns = this.patterns.filter((other) => other.id !== pattern.id);
		this.store();
	}

	private async load(): Promise<void> {
		const response = await fetch(path);
		if (!response.ok) throw new Error(`The patterns answered with ${response.status}.`);
		const answer = (await response.json()) as { signedIn: boolean; patterns: Pattern[] };
		this.signedIn = answer.signedIn;
		if (!answer.signedIn) {
			this.patterns = storedPatterns();
			return;
		}
		this.patterns = answer.patterns;
		await this.moveIntoAccount();
	}

	/** What was saved before signing in moves into the account. What it refuses stays in the browser. */
	private async moveIntoAccount(): Promise<void> {
		let waiting = storedPatterns();
		for (const pattern of waiting) {
			const { name, content } = pattern;
			if (!this.receive(await send('POST', path, { name, content }), false)) return;
			waiting = waiting.filter((other) => other !== pattern);
			localStorage.setItem(storageKey, JSON.stringify(waiting));
		}
	}

	private receive(response: Response | undefined, isNewest = true): boolean {
		if (!response) return false;
		void response.json().then(({ pattern }: { pattern: Pattern }) => {
			// Adding an own shared pattern answers with the one that is listed already
			const others = this.patterns.filter((other) => other.id !== pattern.id);
			if (isNewest) {
				this.patterns = [pattern, ...others];
				return;
			}
			this.patterns = [...others, pattern];
		});
		return true;
	}

	private keep(pattern: Pattern): boolean {
		const { patternsPerUser } = patternLimits;
		if (this.patterns.length >= patternsPerUser) {
			showToast(`You can keep up to ${patternsPerUser} patterns.`, 'error');
			return false;
		}
		this.patterns = [pattern, ...this.patterns];
		return this.store();
	}

	private replace(id: string, next: Pattern): void {
		this.patterns = this.patterns.map((pattern) => {
			if (pattern.id === id) return next;
			return pattern;
		});
		this.store();
	}

	private store(): boolean {
		if (this.signedIn) return true;
		try {
			localStorage.setItem(storageKey, JSON.stringify(this.patterns));
		} catch {
			showToast('The browser has no room left for patterns.', 'error');
			return false;
		}
		return true;
	}
}

let shared: PatternStore | undefined;

/** The one of the editor, whose pages are loaded anew on the way in and out. */
export function editorPatterns(): PatternStore {
	shared ||= new PatternStore();
	return shared;
}
