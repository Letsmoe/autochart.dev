/** The song the editor starts with, for a challenge that is open for mapping. */
import { services } from '#lib/server/app.ts';

export async function challengeSongToMap(
	challengeId: string | null
): Promise<{ id: string; fileName: string } | undefined> {
	if (!challengeId) return undefined;
	const { challenges } = services();
	const challenge = await challenges.find(challengeId);
	if (!challenge || challenges.phaseOf(challenge) !== 'mapping') return undefined;
	const { songAuthorName, songName, songExtension } = challenge;
	const fileName = `${songAuthorName} - ${songName}`.replaceAll(/[/\\]/g, ' ');
	return { id: challenge.id, fileName: `${fileName}${songExtension}` };
}
