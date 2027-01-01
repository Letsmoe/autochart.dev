/** The tempo of the song as version 4 keeps it: in a file of its own, as spans of samples and beats. */
import { numberOr, objectList, type JsonObject } from './json';
import type { BpmEvent, Level } from './model';
import { oggSampleRate } from './ogg';
import { songDurationSeconds } from './summary';
import { TempoMap } from './timing';

const usualFrequency = 44_100;

interface Region {
	seconds: number;
	beats: number;
	frequency: number;
}

/** Samples are whole, so a tempo comes back slightly off. Takes the roundest one that fits them as well. */
function tempoOf({ seconds, beats, frequency }: Region): number {
	const exact = (beats / seconds) * 60;
	const round = [0, 1, 2, 3]
		.map((digits) => Math.round(exact * 10 ** digits) / 10 ** digits)
		.find((tempo) => Math.abs((beats * 60) / tempo - seconds) * frequency <= 1);
	return round || exact;
}

export function readAudioData(file: JsonObject): BpmEvent[] {
	const frequency = numberOr(file.songFrequency, usualFrequency);
	const events = objectList(file.bpmData, 'bpmData').map((region) => {
		const seconds = (numberOr(region.ei, 0) - numberOr(region.si, 0)) / frequency;
		const beats = numberOr(region.eb, 0) - numberOr(region.sb, 0);
		return {
			beat: numberOr(region.sb, 0),
			beatsPerMinute: tempoOf({ seconds, beats, frequency })
		};
	});
	return events.filter((event) => Number.isFinite(event.beatsPerMinute));
}

function frequencyOf({ files, info }: Level): number {
	const song = files.get(info.songFileName);
	return (song && oggSampleRate(song)) || usualFrequency;
}

/** The tempo of the first difficulty, which all of them have to share. */
export function writeAudioData(level: Level): JsonObject {
	const { bpmEvents } = level.difficulties[0].beatmap;
	const tempo = new TempoMap(level.info.beatsPerMinute, bpmEvents);
	const songFrequency = frequencyOf(level);
	const starts = [0, ...bpmEvents.map(({ beat }) => beat).filter((beat) => beat > 0)];
	starts.sort((first, second) => first - second);
	// Without the song its end is unknown; the last tempo still needs some beats
	const endSeconds = Math.max(
		songDurationSeconds(level),
		tempo.seconds(starts[starts.length - 1] + 1)
	);
	const edges = [...starts, tempo.beat(endSeconds)];
	const sample = (beat: number) => Math.round(tempo.seconds(beat) * songFrequency);
	return {
		version: '4.0.0',
		songChecksum: '',
		songSampleCount: Math.round(endSeconds * songFrequency),
		songFrequency,
		bpmData: starts.map((start, index) => {
			const end = edges[index + 1];
			return { si: sample(start), ei: sample(end), sb: start, eb: end };
		}),
		lufsData: []
	};
}
