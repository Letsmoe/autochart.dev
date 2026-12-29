import { services } from '#lib/server/app.ts';
import { readJson } from '#lib/server/apiResponse.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { SectionComment } from '#lib/shared/sectionComments.ts';
import { parseSectionComment } from './sectionComments';

/** The caller has checked that the author may see the level. */
export async function addComment(
	author: SessionUser,
	levelId: string,
	isMapper: boolean,
	request: Request
): Promise<SectionComment> {
	const sent = parseSectionComment(await readJson(request));
	const { sectionComments, limits, activity } = services();
	if (!limits.comments.allow(author.id)) {
		throw new RequestError(429, 'That was a lot of comments. Take a short break.');
	}
	const comment = await sectionComments.add(author, levelId, isMapper, sent);
	activity.record(author.id, 'levelCommented');
	return comment;
}
