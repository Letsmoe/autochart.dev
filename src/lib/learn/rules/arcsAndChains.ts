/** Arcs follow held notes, chains sit on hits, and neither leaves the saber busy elsewhere. */
import type { Arc, Chain } from '#lib/level/index.ts';
import { drumBeats, melodyBeats, type Tone } from '../songs.ts';
import {
	at,
	beatText,
	beatTolerance,
	handName,
	isOn,
	secondsBetween,
	type Finding,
	type Rule,
	type Work
} from './finding.ts';

const heldBeats = 1.5;
const slackBeats = 0.5;
const chainRecoverySeconds = 0.25;

/** Whether the arc starts with a held note and ends no later than it does. */
function followsTone(arc: Arc, tone: Tone): boolean {
	const startsWithIt = Math.abs(arc.beat - tone.beat) < slackBeats;
	const endsWithIt = arc.tailBeat <= tone.beat + tone.beats + slackBeats;
	return startsWithIt && endsWithIt && arc.tailBeat - arc.beat >= 1;
}

export const arcsFollowHeldNotes: Rule = ({ beatmap, song }) => {
	const held = song.lead.filter((tone) => tone.beats >= heldBeats);
	if (beatmap.arcs.length === 0) {
		return [{ message: 'Add an arc over one of the long melody notes.' }];
	}
	const stray = beatmap.arcs.filter((arc) => !held.some((tone) => followsTone(arc, tone)));
	return stray.map((arc) =>
		at(arc.beat, `No long note is held at ${beatText(arc.beat)}. Arcs need one.`)
	);
};

export const arcsKeepTheHand: Rule = ({ beatmap }) => {
	return beatmap.arcs.flatMap((arc) => {
		const inside = beatmap.notes.find(
			(note) =>
				note.color === arc.color &&
				note.beat > arc.beat + beatTolerance &&
				note.beat < arc.tailBeat - beatTolerance
		);
		if (inside === undefined) {
			return [];
		}
		const message = `Your ${handName(arc.color)} hand holds an arc, but has a note at ${beatText(inside.beat)}.`;
		return [at(inside.beat, message)];
	});
};

function chainFinding(work: Work, chain: Chain): Finding[] {
	const sounds = [...drumBeats(work.song), ...melodyBeats(work.song)];
	if (!isOn(chain.beat, sounds)) {
		return [at(chain.beat, `Nothing hits at ${beatText(chain.beat)}. Chains need a hit.`)];
	}
	const rushed = work.beatmap.notes.some((note) => {
		const gap = secondsBetween(work, chain.beat, note.beat);
		return note.color === chain.color && gap > 0.01 && gap < chainRecoverySeconds;
	});
	if (rushed) {
		return [at(chain.beat, `The chain at ${beatText(chain.beat)} has no time to finish.`)];
	}
	return [];
}

export const chainsOnHits: Rule = (work) => {
	if (work.beatmap.chains.length === 0) {
		return [{ message: 'Make one note into a chain.' }];
	}
	return work.beatmap.chains.flatMap((chain) => chainFinding(work, chain));
};
