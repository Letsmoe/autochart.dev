/** A level the visitor may see. A hidden one gets the same 404 as a missing one. */
import { services } from '#lib/server/app.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { canView } from './access';
import { findLevel, type LevelRow } from './levelRecords';

export async function viewableLevel(locals: App.Locals, id: string): Promise<LevelRow> {
	const level = await findLevel(services().surreal, id);
	if (!level || !canView(level, locals.user)) {
		throw new RequestError(404, 'There is no such level.');
	}
	return level;
}
