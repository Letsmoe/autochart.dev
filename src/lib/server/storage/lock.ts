/**
 * Runs operations one after another, within this process; a failed one does not stop the next. For example, so
 * that no file is removed while a new record is about to use it.
 */
export function createLock() {
	let queue: Promise<unknown> = Promise.resolve();
	return function withLock<Result>(operation: () => Promise<Result>): Promise<Result> {
		const result = queue.then(operation);
		queue = result.catch(() => undefined);
		return result;
	};
}
