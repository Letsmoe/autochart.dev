/** Reads the recording of a play that somebody sent, which is untrusted. */
import { inflateRawSync } from 'node:zlib';
import { RequestError } from '#lib/server/requestError.ts';
import {
	packedContent,
	parseRecording,
	RecordingError,
	type Recording
} from '#lib/shared/rankings/recording.ts';

export * from '#lib/shared/rankings/recording.ts';

export const recordingLimits = { bytes: 3_000_000, unpackedBytes: 12_000_000 };

function unpacked(packed: Uint8Array): Uint8Array {
	try {
		return inflateRawSync(packed, { maxOutputLength: recordingLimits.unpackedBytes });
	} catch {
		throw new RecordingError('it is broken or too large');
	}
}

export function readRecording(file: Uint8Array): Recording {
	try {
		return parseRecording(unpacked(packedContent(file)));
	} catch (error) {
		if (error instanceof RecordingError) throw new RequestError(422, error.message);
		throw error;
	}
}
