/** Fetches the recording of a play from a leaderboard. */
import { packedContent, parseRecording, type Recording } from '#lib/shared/rankings/recording.ts';

async function inflated(packed: Uint8Array): Promise<Uint8Array> {
	const stream = new Blob([packed as BlobPart])
		.stream()
		.pipeThrough(new DecompressionStream('deflate-raw'));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function loadRecording(playId: string, signal: AbortSignal): Promise<Recording> {
	const response = await fetch(`/api/plays/${playId}/replay`, { signal });
	if (!response.ok) throw new Error(`The replay answered with ${response.status}.`);
	const file = new Uint8Array(await response.arrayBuffer());
	return parseRecording(await inflated(packedContent(file)));
}
