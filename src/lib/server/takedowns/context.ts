/** What the steps of the takedown process work with, and how they store their changes and log them. */
import { surql, type BoundQuery, type Surreal } from 'surrealdb';
import type { TakedownRules } from './rules';
import type { SubjectReference } from './subjects';
import type { TakedownTexts } from './texts';
import type { Clock } from './time';

export interface TakedownContext {
	surreal: Surreal;
	clock: Clock;
	rules: TakedownRules;
	texts: TakedownTexts;
	/** Public address of the site, for the links in mails. */
	origin: string;
	secret: string;
	/** Told about everything that waits for a person. */
	operatorEmail: string | undefined;
	/** Deletes the files of a level or saber for good. */
	purgeFiles(subject: SubjectReference): Promise<void>;
	/** Called when something may have been taken down, or an account suspended. */
	afterChange?(): Promise<void>;
}

/** Applies all statements or none, so a change never loses its mails. */
export async function commit(context: TakedownContext, statements: BoundQuery[]): Promise<void> {
	const transaction = await context.surreal.beginTransaction();
	try {
		for (const statement of statements) {
			await transaction.query(statement);
		}
		await transaction.commit();
	} catch (error) {
		// A transaction that failed to commit is already gone, which must not hide why
		await transaction.cancel().catch(() => {});
		throw error;
	}
}

export function logEntry(
	context: TakedownContext,
	noticeId: string,
	action: string,
	actor: string,
	detail = ''
): BoundQuery {
	const entry = { noticeId, action, actor, detail, createdAt: context.clock() };
	return surql`CREATE takedownLog CONTENT ${entry}`;
}
