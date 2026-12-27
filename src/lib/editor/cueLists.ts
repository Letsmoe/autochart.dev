/** Edits of many cues of a show at once, wherever in it they are. */
import { inOrder } from '#lib/elements/choreographies.ts';
import type { Cue, ElementShow, StageCue, Thing } from '#lib/elements/model.ts';
import type { AnyCue } from './cueEditing';
import { thingsOf, withThings } from './showEditing';

/** A cue and the element or group it is on; without one it changes the stage. */
export type Clip = { cue: Cue; thingId: string } | { cue: StageCue; thingId?: undefined };

/** A show, and which of its cues are chosen now. */
export interface ChosenCues {
	show: ElementShow;
	chosen: Set<AnyCue>;
}

/** The chosen cues that are still there, as after an undo some may not be. */
export function chosenThingCues(
	show: ElementShow,
	chosen: ReadonlySet<AnyCue>
): { cue: Cue; thing: Thing }[] {
	if (chosen.size === 0) {
		return [];
	}
	return thingsOf(show).flatMap((thing) =>
		(thing.cues || []).filter((cue) => chosen.has(cue)).map((cue) => ({ cue, thing }))
	);
}

export function chosenClips(show: ElementShow, chosen: ReadonlySet<AnyCue>): Clip[] {
	return [
		...chosenThingCues(show, chosen).map(({ cue, thing }) => ({ cue, thingId: thing.id })),
		...show.stage.filter((cue) => chosen.has(cue)).map((cue) => ({ cue }))
	];
}

type Change = <Timed extends AnyCue>(cue: Timed) => Timed | undefined;

function changedCues<Timed extends AnyCue>(
	cues: Timed[],
	chosen: ReadonlySet<AnyCue>,
	change: Change,
	next: Set<AnyCue>
): Timed[] {
	if (!cues.some((cue) => chosen.has(cue))) {
		return cues;
	}
	const list = cues.flatMap((cue) => {
		if (!chosen.has(cue)) {
			return [cue];
		}
		const replacement = change(cue);
		if (replacement === undefined) {
			return [];
		}
		next.add(replacement);
		return [replacement];
	});
	return inOrder(list);
}

/** Replaces cues, or removes those without a replacement. */
export function withReplacedCues(
	show: ElementShow,
	cues: ReadonlySet<AnyCue>,
	change: Change
): ChosenCues {
	const chosen = new Set<AnyCue>();
	const next = withThings(show, (thing) => {
		const old = thing.cues || [];
		const changed = changedCues(old, cues, change, chosen);
		if (changed === old) {
			return thing;
		}
		return { ...thing, cues: changed };
	});
	return { show: { ...next, stage: changedCues(show.stage, cues, change, chosen) }, chosen };
}

/** Adds cues to the things they are for, and to the stage. */
export function withAddedCues(show: ElementShow, clips: Clip[]): ChosenCues {
	const byThing = new Map<string, Cue[]>();
	const ofStage: StageCue[] = [];
	for (const clip of clips) {
		if (clip.thingId === undefined) {
			ofStage.push(clip.cue);
			continue;
		}
		byThing.set(clip.thingId, [...(byThing.get(clip.thingId) || []), clip.cue]);
	}
	const next = withThings(show, (thing) => {
		const added = byThing.get(thing.id);
		if (added === undefined) {
			return thing;
		}
		return { ...thing, cues: inOrder([...(thing.cues || []), ...added]) };
	});
	const stage = inOrder([...show.stage, ...ofStage]);
	return { show: { ...next, stage }, chosen: new Set(clips.map(({ cue }) => cue)) };
}

/** The cue with other fields. One that is given as undefined is taken out. */
export function withFields<Timed extends AnyCue>(cue: Timed, values: Partial<Cue>): Timed {
	const next = { ...cue, ...values };
	for (const name of Object.keys(values) as (keyof Cue)[]) {
		if (values[name] === undefined) {
			delete (next as Partial<Cue>)[name];
		}
	}
	return next;
}
