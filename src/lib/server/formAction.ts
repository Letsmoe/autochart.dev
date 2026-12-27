import { fail } from '@sveltejs/kit';
import { RequestError } from './requestError';

/** Shows a refusal next to the form instead of on an error page. */
export async function handled<Result>(run: () => Promise<Result>) {
	try {
		return await run();
	} catch (error) {
		if (error instanceof RequestError) {
			return fail(error.status, { message: error.message });
		}
		throw error;
	}
}
