import { adminAction, type AdminForm } from '#lib/server/admin/adminAction.ts';
import { services } from '#lib/server/app.ts';
import { assertMay, requirePermission } from '#lib/server/auth/guards.ts';
import { decideOnLevel } from '#lib/server/moderation/levelDecision.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { listenTo } from '#lib/server/songs/mediaTools.ts';
import { ToolFailure } from '#lib/server/songs/runTool.ts';
import {
	blockSongOfLevel,
	describeSongs,
	listStruckSongs,
	unblockSong
} from '#lib/server/songs/songBlocks.ts';
import { SongLibrary } from '#lib/server/songs/songLibrary.ts';
import { levelIdFromAddress } from '#lib/server/takedowns/forms.ts';
import { levelLimits } from '#lib/shared/catalogue.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requirePermission(locals, 'songs');
	return { songs: await listStruckSongs(services().surreal) };
};

/** `targetId` is the address of a level with the song. */
async function block({ decision, form }: AdminForm) {
	const targetId = levelIdFromAddress(decision.targetId);
	const removesLevels = form.get('removeLevels') === 'yes';
	if (removesLevels) assertMay(decision.admin, 'levels');
	const levels = await blockSongOfLevel(services().surreal, { ...decision, targetId });
	await services().openLevels.closeForbidden();
	if (!removesLevels) return;
	for (const level of levels.filter(({ down }) => !down)) {
		await decideOnLevel({ ...decision, targetId: level.id }, 'removed');
	}
}

async function unblock({ decision }: AdminForm) {
	await unblockSong(services().surreal, decision);
	await services().levels.forgetSongIfUnused(decision.targetId);
}

async function fingerprintOf(file: File) {
	try {
		const { fingerprint } = await listenTo(new Uint8Array(await file.arrayBuffer()));
		return fingerprint;
	} catch (error) {
		if (error instanceof ToolFailure) throw new RequestError(422, 'This file holds no music.');
		throw error;
	}
}

/** Which songs on the site have the same recording as an audio file. The file is not kept. */
async function lookUp({ form }: AdminForm) {
	const file = form.get('song');
	if (!(file instanceof File) || file.size === 0)
		throw new RequestError(400, 'Choose a song file.');
	if (file.size > levelLimits.archiveBytes) {
		throw new RequestError(413, 'The song may be up to 40 MB.');
	}
	const { surreal } = services();
	const hashes = await new SongLibrary(surreal).findSame(await fingerprintOf(file));
	return { fileName: file.name, matches: await describeSongs(surreal, hashes) };
}

export const actions: Actions = {
	block: adminAction('songs', block),
	unblock: adminAction('songs', unblock),
	lookUp: adminAction('songs', lookUp)
};
