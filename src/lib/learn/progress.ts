/** Which lessons are done, kept in the browser. */

const doneKey = 'learn-done';
const dismissedKey = 'learn-offer-dismissed';

export type Keeping = Pick<Storage, 'getItem' | 'setItem'>;

export function doneLessons(storage: Keeping): string[] {
	try {
		const stored: unknown = JSON.parse(storage.getItem(doneKey) || '[]');
		if (Array.isArray(stored)) {
			return stored.filter((id) => typeof id === 'string');
		}
		return [];
	} catch {
		return [];
	}
}

export function markDone(storage: Keeping, id: string): void {
	const done = new Set(doneLessons(storage));
	done.add(id);
	storage.setItem(doneKey, JSON.stringify([...done]));
}

/** The first lesson that is not done, or nothing once all are. */
export function nextLesson<Item extends { id: string }>(
	lessons: Item[],
	done: string[]
): Item | undefined {
	return lessons.find((lesson) => !done.includes(lesson.id));
}

/** Only for those who haven't begun. */
export function isOffered(storage: Keeping): boolean {
	return storage.getItem(dismissedKey) === null && doneLessons(storage).length === 0;
}

export function dismissOffer(storage: Keeping): void {
	storage.setItem(dismissedKey, 'yes');
}
