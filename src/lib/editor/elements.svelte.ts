/** The light show of the difficulty being edited, what is chosen of it, and every action on it. */
/* eslint-disable svelte/prefer-svelte-reactivity -- sets are replaced, never changed in place */
import { inOrder, withReady, type ReadyChoreographyId } from '#lib/elements/choreographies.ts';
import { endOf, runningBeats } from '#lib/elements/cueTiming.ts';
import { channelsOf, kindName, newElement } from '#lib/elements/kinds.ts';
import {
	copyCount,
	isGroup,
	memberId,
	showLimits,
	type Channel,
	type Cue,
	type CueTargets,
	type CueTiming,
	type ElementGroup,
	type ElementKind,
	type ElementShow,
	type LightElement,
	type StageCue,
	type Thing,
	type Triple
} from '#lib/elements/model.ts';
import { LaneCheck } from '#lib/elements/playLane.ts';
import { sharesShow, showOf, withShow } from '#lib/elements/showFiles.ts';
import type { Difficulty, Level, LevelObject } from '#lib/level/index.ts';
import type { ElementHandles, ElementPlace } from '#lib/preview/elementGizmo.ts';
import {
	beatTolerance,
	fittingCue,
	isUnderWay,
	nearestRotation,
	repeated,
	rulingCue,
	withArrival,
	withLightFrom,
	withNewCue,
	withShown,
	type AnyCue,
	type ThingWithCue
} from './cueEditing';
import {
	chosenClips,
	chosenThingCues,
	withAddedCues,
	withFields,
	withReplacedCues,
	type ChosenCues,
	type Clip
} from './cueLists';
import {
	copiedAlongLine,
	copiedAroundRing,
	copiesOfThings,
	elementIdsIn,
	grouped,
	groupsAround,
	middleOf,
	outermost,
	thingsOf,
	thingWith,
	ungrouped,
	withChanged,
	withCopies,
	withMembers,
	withMirrored,
	withoutMembers,
	withoutThings,
	type Added,
	type RingOfCopies
} from './showEditing';
import { restColors, shownValues, type ShownValues } from './shownValues';
import { pivotOf, shifted } from './thingChanges';

/** The part of `EditorState` this works on. */
interface LevelHolder {
	readonly level: Level;
	readonly difficulty: Difficulty;
	/** Exactly where the song is, and the grid line next to that. */
	readonly beat: number;
	readonly cursorBeat: number;
	setLevel(level: Level, joinKey?: string): void;
	setLevelFrom(from: Level, level: Level, joinKey?: string): void;
	inLevel<Item extends LevelObject>(items: ReadonlySet<Item>): ReadonlySet<Item>;
	seekBeat(beat: number): void;
}

/** The show as it was before it was changed at a beat. */
interface Changes {
	beat: number;
	before: ElementShow;
	after: ElementShow;
}

/** So that a copy does not hide in the original. */
const copyOffset: Triple = [0, 0.5, -1.5];
const stageFade = 1;
const laneCheckDelay = 200;
const laneCheckMilliseconds = 8;

function newId(): string {
	return crypto.randomUUID().slice(0, 13);
}

function overLimit({ elements }: ElementShow): string | undefined {
	const copies = elements.reduce((sum, element) => sum + copyCount(element), 0);
	if (copies > showLimits.copies) {
		return `A light show has at most ${showLimits.copies} elements, copies included.`;
	}
	return undefined;
}

export class ElementEditing {
	/** While the visitor works on elements, the actions on a selection mean them instead of notes. */
	active = $state(false);
	/** Of elements and groups. The last one was chosen last. */
	selectedIds = $state.raw<string[]>([]);
	chosenCues = $state.raw<ReadonlySet<AnyCue>>(new Set());
	handles = $state<ElementHandles>('translate');
	/** Whether one of the handles is being pulled. */
	isDragging = $state(false);
	/** Metres for one press of a key, and for the handles while Ctrl is held. */
	step = $state(0.25);
	/** Of what the pointer is on in a list, which the 3D view outlines. */
	hoveredId = $state<string>();
	/** Whether edits also go to the difficulties that have the same show. Otherwise this one gets its own. */
	editsAllSharing = $state(false);
	/** Of the elements that come where notes fly, as `watchLane` last found them. */
	hidingIds = $state.raw<string[]>([]);
	private copiedThings: { show: ElementShow; ids: string[] } | undefined;
	private cueClips: Clip[] = [];
	private changes: Changes | undefined;

	show: ElementShow = $derived.by(() => showOf(this.holder.difficulty));
	all: LightElement[] = $derived.by(() => this.show.elements);
	groups: ElementGroup[] = $derived.by(() => this.show.groups);
	stage: StageCue[] = $derived.by(() => this.show.stage);
	/** The other difficulties with the same show. */
	sharedWith: Difficulty[] = $derived.by(() => {
		const { level, difficulty } = this.holder;
		return level.difficulties.filter(
			(other) => other !== difficulty && sharesShow(other, difficulty)
		);
	});
	selected: Thing[] = $derived.by(() => {
		const ids = new Set(this.selectedIds);
		return thingsOf(this.show).filter((thing) => ids.has(thing.id));
	});
	/** The one whose fields are shown. */
	main: Thing | undefined = $derived.by(() =>
		this.selected.find((thing) => thing.id === this.selectedIds.at(-1))
	);
	mainElement: LightElement | undefined = $derived.by(() => {
		if (this.main === undefined || isGroup(this.main)) {
			return undefined;
		}
		return this.main;
	});
	mainGroup: ElementGroup | undefined = $derived.by(() => {
		if (this.main === undefined || !isGroup(this.main)) {
			return undefined;
		}
		return this.main;
	});
	/** The chosen elements and those in chosen groups. */
	outlinedIds: ReadonlySet<string> = $derived.by(() => elementIdsIn(this.show, this.selectedIds));
	hoveredIds: ReadonlySet<string> = $derived.by(() => {
		if (this.hoveredId === undefined) {
			return new Set<string>();
		}
		return elementIdsIn(this.show, [this.hoveredId]);
	});
	/** What has a lane in the timeline: the chosen things, or all that have cues if none is chosen. */
	inTimeline: Thing[] = $derived.by(() => {
		if (this.selected.length > 0) {
			return this.selected;
		}
		return thingsOf(this.show).filter(({ cues = [] }) => cues.length > 0);
	});
	/** How the main one looks at the cursor, without what its groups make of it. */
	shown: ShownValues | undefined = $derived.by(() => {
		if (this.main === undefined) {
			return undefined;
		}
		return shownValues(this.main, this.beat, this.show);
	});
	/** The cue that changes to the main one go to now, unless they go to its start. */
	target: Cue | undefined = $derived.by(() => {
		const { main, handles } = this;
		if (main === undefined) {
			return undefined;
		}
		const name = ({ translate: 'position', rotate: 'rotation', scale: 'scale' } as const)[handles];
		return this.chosenCueOf(main) || rulingCue(main, this.beat, name);
	});

	constructor(private readonly holder: LevelHolder) {}

	private get beat(): number {
		return this.holder.beat + beatTolerance;
	}

	/** The point the handles turn the main one around, from its position. */
	get mainPivot(): Triple {
		if (this.main === undefined) {
			return [0, 0, 0];
		}
		return pivotOf(this.main);
	}

	/**
	 * Looks for elements in the way of notes once the visitor pauses, bit by bit because it takes long for a large
	 * show. Returns what stops it.
	 */
	watchLane(show: ElementShow): () => void {
		let check: LaneCheck | undefined;
		const goOn = () => {
			check ||= new LaneCheck(show);
			if (check.run(laneCheckMilliseconds)) {
				this.hidingIds = [...check.found];
				return;
			}
			timer = setTimeout(goOn, 0);
		};
		let timer = setTimeout(goOn, laneCheckDelay);
		return () => clearTimeout(timer);
	}

	/** Takes over the change, or returns why that is not possible. */
	private set(show: ElementShow, joinKey = ''): string | void {
		const problem = overLimit(show);
		if (problem !== undefined) {
			return problem;
		}
		this.holder.setLevel(withShow(this.holder.level, this.edited, show), joinKey);
	}

	/** The difficulties whose show is edited. */
	private get edited(): Difficulty[] {
		if (this.editsAllSharing) {
			return [this.holder.difficulty, ...this.sharedWith];
		}
		return [this.holder.difficulty];
	}

	private setAdded({ show, ids }: Added): string | void {
		const problem = this.set(show);
		if (problem) {
			return problem;
		}
		this.selectedIds = ids;
	}

	private setCues({ show, chosen }: ChosenCues, joinKey = ''): string | void {
		const problem = this.set(show, joinKey);
		if (problem) {
			return problem;
		}
		this.chosenCues = chosen;
	}

	/** Gives other difficulties the show of this one, which they share from then on. */
	copyShowTo(difficulties: Difficulty[]): void {
		this.holder.setLevel(withShow(this.holder.level, difficulties, this.show));
	}

	/** Adds an element and chooses it. May return why that is not possible. */
	add(kind: ElementKind, values: Partial<LightElement> = {}): string | void {
		const element: LightElement = { ...newElement(kind, newId()), ...values };
		return this.setAdded({
			show: { ...this.show, elements: [...this.all, element] },
			ids: [element.id]
		});
	}

	/** Drops a ready choreography in at the cursor. May return why that is not possible. */
	addReady(ready: { id: ReadyChoreographyId; beats: number }): string | void {
		const id = newId();
		const show = withReady(this.show, ready, this.holder.cursorBeat, id);
		let ids = this.selectedIds;
		if (show.elements.some((element) => element.id === id)) {
			ids = [id];
		}
		return this.setAdded({ show, ids });
	}

	/** Adds a generated show in place of the things with these ids. May return why that is not possible. */
	takeWritten(written: ElementShow, replacedIds: string[], hidesStage: boolean): string | void {
		const kept = withoutThings(this.show, replacedIds);
		const { stage } = kept;
		const firstBeat = Math.min(
			...written.elements.flatMap(({ cues = [] }) => cues.map(({ beat }) => beat))
		);
		const isHiding = stage.some(({ beat, brightness }) => brightness === 0 && beat <= firstBeat);
		const show = {
			elements: [...kept.elements, ...written.elements],
			groups: [...kept.groups, ...written.groups],
			paths: { ...kept.paths, ...written.paths },
			stage
		};
		if (hidesStage && !isHiding && written.elements.length > 0) {
			show.stage = inOrder([...stage, { beat: Math.max(0, Math.floor(firstBeat)), brightness: 0 }]);
		}
		// Not selected, for the outlines would hide what it looks like
		return this.setAdded({ show, ids: [] });
	}

	select(id: string | undefined, adding: boolean): void {
		if (!adding) {
			this.chosenCues = new Set();
		}
		if (id === undefined) {
			this.selectedIds = [];
			return;
		}
		if (!adding) {
			this.selectedIds = [id];
			return;
		}
		const others = this.selectedIds.filter((other) => other !== id);
		if (others.length === this.selectedIds.length) {
			others.push(id);
		}
		this.selectedIds = others;
	}

	/**
	 * For a click on an element in the picture: chooses the outermost group it is in first, and with every further
	 * click the next one inside, down to the element.
	 */
	pick(id: string | undefined, adding: boolean): void {
		if (id === undefined) {
			this.select(undefined, adding);
			return;
		}
		const fromOutside = [
			...groupsAround(this.show, id)
				.map((group) => group.id)
				.toReversed(),
			id
		];
		const last = this.selectedIds.at(-1);
		const place = fromOutside.findIndex((candidate) => candidate === last);
		if (adding || place < 0) {
			this.select(fromOutside[0], adding);
			return;
		}
		this.select(fromOutside[Math.min(place + 1, fromOutside.length - 1)], false);
	}

	/** Everything that is not in a group, and the outermost groups. */
	selectAll(): void {
		this.selectedIds = [
			...outermost(
				this.show,
				thingsOf(this.show).map(({ id }) => id)
			)
		];
	}

	/** The cues that the timeline shows, from the first beat to just before the other. */
	chooseCuesBetween(firstBeat: number, endBeat: number): void {
		const cues = [...this.show.stage, ...this.inTimeline.flatMap(({ cues = [] }) => cues)];
		this.chosenCues = new Set(cues.filter(({ beat }) => beat >= firstBeat && beat < endBeat));
	}

	private changeSelected(change: (thing: Thing) => Thing, joinKey = ''): string | void {
		if (this.selected.length > 0) {
			return this.set(withChanged(this.show, new Set(this.selectedIds), change), joinKey);
		}
	}

	/** Changes what holds for the whole song. May return why that is not possible. */
	changeMain(values: Partial<LightElement> | Partial<ElementGroup>, joinKey = ''): string | void {
		const { main } = this;
		if (main === undefined) {
			return;
		}
		const change = (thing: Thing) => ({ ...thing, ...values }) as Thing;
		return this.set(withChanged(this.show, new Set([main.id]), change), joinKey);
	}

	/** Replaces the channels of the main element, whose colours are in its channels from then on. */
	private setChannels(channels: Channel[], joinKey: string): string | void {
		const { mainElement } = this;
		if (mainElement === undefined) {
			return;
		}
		const element = { ...mainElement, channels };
		delete element.color;
		return this.set(
			withChanged(this.show, new Set([element.id]), () => element),
			joinKey
		);
	}

	private get coloredChannels(): Channel[] {
		if (this.mainElement === undefined) {
			return [];
		}
		const colors = restColors(this.mainElement);
		return channelsOf(this.mainElement).map((channel, index) => {
			if (channel.color === colors[index]) {
				return channel;
			}
			return { ...channel, color: colors[index] };
		});
	}

	changeChannel(index: number, values: Partial<Channel>, joinKey = ''): void {
		const channels = this.coloredChannels.map((channel, number) => {
			if (number !== index) {
				return channel;
			}
			return { ...channel, ...values };
		});
		this.setChannels(channels, joinKey);
	}

	/** One colour for a piece, or two for a gradient from its lower to its upper end. */
	setGradient(hasGradient: boolean): void {
		const [first, second = first] = this.coloredChannels;
		let channels = [first];
		if (hasGradient) {
			channels = [first, second];
		}
		this.setChannels(channels, '');
	}

	/** The one chosen cue of a thing, while the cursor is where it can be seen. */
	private chosenCueOf(thing: Thing): Cue | undefined {
		if (this.chosenCues.size === 0) {
			return undefined;
		}
		const [chosen, ...more] = (thing.cues || []).filter((cue) => this.chosenCues.has(cue));
		const isSeen =
			chosen !== undefined && isUnderWay(chosen, thing, this.beat, this.show) && more.length === 0;
		if (!isSeen) {
			return undefined;
		}
		return chosen;
	}

	/** Makes things look as wanted at the cursor, and remembers how they were for `setCue`. */
	private showAs(
		ids: ReadonlySet<string>,
		wanted: (thing: Thing) => Partial<ShownValues>,
		joinKey: string
	): void {
		const { beat, show: before } = this;
		const chosenCues = new Set(this.chosenCues);
		const show = withChanged(before, ids, (thing) => {
			const chosen = this.chosenCueOf(thing);
			const edited = withShown({ thing, chosen }, wanted(thing), beat, before);
			if (chosen !== undefined && edited.chosen !== undefined) {
				chosenCues.delete(chosen);
				chosenCues.add(edited.chosen);
			}
			return edited.thing;
		});
		const known = this.changesHere();
		this.set(show, joinKey);
		this.chosenCues = chosenCues;
		this.changes = { beat: this.holder.cursorBeat, before, after: this.show };
		if (known !== undefined) {
			this.changes.before = known.before;
		}
	}

	/** What was changed since the cursor came to this beat. */
	private changesHere(): Changes | undefined {
		const { changes } = this;
		if (changes?.beat === this.holder.cursorBeat && changes.after === this.show) {
			return changes;
		}
		return undefined;
	}

	/** Makes the main one look as wanted at the cursor. Changes with one key at one beat are undone together. */
	changeShown(values: Partial<ShownValues>, joinKey: string): void {
		if (this.main !== undefined) {
			const key = `${joinKey}@${this.holder.cursorBeat}`;
			this.showAs(new Set([this.main.id]), () => values, key);
		}
	}

	/** The same for everything that is chosen, as for a colour or a brightness. */
	changeAllShown(values: Partial<ShownValues>, joinKey: string): void {
		const key = `${joinKey}@${this.holder.cursorBeat}`;
		this.showAs(new Set(this.selectedIds), (thing) => this.fittingValues(thing, values), key);
	}

	/** A single colour goes to all channels of a thing. */
	private fittingValues(thing: Thing, values: Partial<ShownValues>): Partial<ShownValues> {
		const { color } = values;
		if (color === undefined || color.length !== 1 || isGroup(thing)) {
			return values;
		}
		return { ...values, color: channelsOf(thing).map(() => color[0]) };
	}

	private movedBy(thing: Thing, by: Triple): Partial<ShownValues> {
		const { position } = shownValues(thing, this.beat, this.show);
		return { position: position.map((value, axis) => value + by[axis]) as Triple };
	}

	/** Puts a thing where its handles are; the other chosen ones move along. */
	place(id: string, place: Partial<ElementPlace>, joinKey: string): void {
		const held = thingWith(this.show, id);
		if (held === undefined) {
			return;
		}
		const old = shownValues(held, this.beat, this.show);
		const wanted = { ...place };
		if (place.rotation !== undefined) {
			wanted.rotation = nearestRotation(place.rotation, old.rotation);
		}
		const { position = old.position } = place;
		const by = position.map((value, axis) => value - old.position[axis]) as Triple;
		const wantedOf = (thing: Thing) => {
			if (thing.id === id) {
				return wanted;
			}
			return this.movedBy(thing, by);
		};
		this.showAs(outermost(this.show, [...this.selectedIds, id]), wantedOf, joinKey);
	}

	/** By steps to the right, up and away from the player. */
	nudge(right: number, up: number, away: number, joinKey = ''): void {
		const by: Triple = [right * this.step, up * this.step, -away * this.step];
		const ids = outermost(this.show, this.selectedIds);
		if (ids.size > 0) {
			this.showAs(ids, (thing) => this.movedBy(thing, by), joinKey);
		}
	}

	mirror(): void {
		if (this.selected.length > 0) {
			this.set(withMirrored(this.show, this.selectedIds));
		}
	}

	remove(): void {
		if (this.selected.length > 0) {
			this.set(withoutThings(this.show, this.selectedIds));
			this.selectedIds = [];
		}
	}

	duplicate(): string | void {
		if (this.selected.length > 0) {
			const change = (thing: Thing) => shifted(thing, copyOffset, this.show.paths);
			return this.setAdded(withCopies(this.show, this.selectedIds, newId, change));
		}
	}

	/** `count` times the chosen things in a line, those that are there included. */
	copyAlongLine(line: { count: number; step: Triple }): string | void {
		return this.setAdded(copiedAlongLine(this.show, this.selectedIds, line, newId));
	}

	/** `count` times the chosen things around a point, those that are there included. */
	copyAroundRing(ring: RingOfCopies): string | void {
		return this.setAdded(copiedAroundRing(this.show, this.selectedIds, ring, newId));
	}

	/** Where the chosen things are together, as a first idea for the middle of a ring. */
	get middle(): Triple {
		if (this.selected.length === 0) {
			return [0, 0, 0];
		}
		return middleOf(this.selected);
	}

	/** Puts the chosen things into a new group and chooses that. */
	group(): string | void {
		if (this.selected.length > 0) {
			const id = newId();
			return this.setAdded({ show: grouped(this.show, this.selectedIds, id), ids: [id] });
		}
	}

	/** Takes the chosen groups away and chooses what was in them. */
	ungroup(): void {
		const groups = this.selected.filter(isGroup);
		if (groups.length === 0) {
			return;
		}
		const gone = new Set(groups.map(({ id }) => id));
		const members = groups.flatMap((group) => groupMemberIds(group));
		const others = this.selectedIds.filter((id) => !gone.has(id));
		this.set(groups.reduce((show, { id }) => ungrouped(show, id), this.show));
		this.selectedIds = [...new Set([...others, ...members])].filter((id) => !gone.has(id));
	}

	/** The groups that something is in, from the inside to the outside. */
	groupsOf(id: string): ElementGroup[] {
		return groupsAround(this.show, id);
	}

	/** Puts the chosen things into a group that is there. */
	addToGroup(groupId: string): void {
		this.set(withMembers(this.show, groupId, this.selectedIds));
	}

	removeFromGroup(groupId: string): void {
		this.set(withoutMembers(this.show, groupId, this.selectedIds));
	}

	/** Gives the chosen things a new cue each, which is chosen then. */
	private addCues(make: (thing: Thing) => ThingWithCue): string | void {
		const added = new Set<AnyCue>();
		const problem = this.changeSelected((thing) => {
			const made = make(thing);
			added.add(made.cue);
			return made.thing;
		});
		if (problem) {
			return problem;
		}
		this.chosenCues = added;
	}

	/**
	 * Lets the chosen things arrive at the cursor as they stand there. What was changed at this beat goes to the
	 * new cues, and what came before stays as it was. May return why that is not possible.
	 */
	setCue(): string | void {
		const beat = this.holder.cursorBeat;
		const before = this.changesHere()?.before || this.show;
		const old = new Map(thingsOf(before).map((thing) => [thing.id, thing]));
		return this.addCues((thing) => {
			const reached = (thing.cues || []).find(
				(cue) => Math.abs(endOf(cue, thing, this.show) - beat) < beatTolerance
			);
			if (reached !== undefined) {
				return { thing, cue: reached };
			}
			return withArrival(thing, old.get(thing.id) || thing, beat, this.show);
		});
	}

	/** Lights the chosen things up from the cursor on, or puts them out. */
	setLit(isLit: boolean): string | void {
		return this.addCues((thing) => withLightFrom(thing, this.holder.cursorBeat, isLit, this.show));
	}

	/**
	 * Gives the chosen things a cue at the cursor that says exactly this. For groups with `each: true`, it does so to
	 * every member. May return why that is not possible.
	 */
	addCue(values: Omit<Cue, 'beat'>): string | void {
		const wanted: Cue = { beat: this.holder.cursorBeat, ...values };
		return this.addCues((thing) => {
			const cue = fittingCue(wanted, thing, this.show);
			return { thing: withNewCue(thing, cue), cue };
		});
	}

	/** Dims the stage from the cursor on, or lights it up again. */
	setStage(brightness: number): string | void {
		const beat = this.holder.cursorBeat;
		const cue: StageCue = { beat, duration: stageFade, easing: 'inOutSine', brightness };
		const others = this.stage.filter((other) => Math.abs(other.beat - beat) > beatTolerance);
		const show = { ...this.show, stage: inOrder([...others, cue]) };
		return this.setCues({ show, chosen: new Set([cue]) });
	}

	/** Those of elements and groups. */
	get chosenElementCues(): { cue: Cue; thing: Thing }[] {
		return chosenThingCues(this.show, this.chosenCues);
	}

	get chosenStageCues(): StageCue[] {
		return this.stage.filter((cue) => this.chosenCues.has(cue));
	}

	get hasChosenCues(): boolean {
		return this.chosenElementCues.length + this.chosenStageCues.length > 0;
	}

	/** The cues if some are chosen, else the elements and groups. */
	removeChosen(): void {
		if (this.hasChosenCues) {
			this.removeCues();
			return;
		}
		this.remove();
	}

	/** Chooses only this cue and moves the cursor to where it has done its work. */
	showCue(cue: AnyCue): void {
		this.chosenCues = new Set([cue]);
		const [found] = this.chosenElementCues;
		if (found === undefined) {
			this.holder.seekBeat(cue.beat + runningBeats(cue, this.show.paths));
			return;
		}
		const { thing } = found;
		this.selectedIds = [...this.selectedIds.filter((id) => id !== thing.id), thing.id];
		this.holder.seekBeat(endOf(found.cue, thing, this.show));
	}

	removeCues(): void {
		this.setCues(withReplacedCues(this.show, this.chosenCues, () => undefined));
	}

	/** Gives the chosen cues other fields. One that is given as undefined is taken out. */
	changeCues(values: Partial<Omit<Cue, 'beat'>>, joinKey = ''): void {
		const { duration, easing, repeat } = values;
		const timing: Partial<CueTiming> = {};
		for (const [name, value] of Object.entries({ duration, easing, repeat })) {
			if (name in values) {
				Object.assign(timing, { [name]: value });
			}
		}
		const ofStage = new Set<AnyCue>(this.stage);
		const change = <Timed extends AnyCue>(cue: Timed): Timed => {
			if (ofStage.has(cue)) {
				return withFields(cue, timing);
			}
			return withFields(cue, values);
		};
		this.setCues(withReplacedCues(this.show, this.chosenCues, change), joinKey);
	}

	changeStageCues(brightness: number, joinKey: string): void {
		const change = <Timed extends AnyCue>(cue: Timed): Timed => ({ ...cue, brightness });
		const cues = new Set<AnyCue>(this.chosenStageCues);
		this.setCues(withReplacedCues(this.show, cues, change), joinKey);
	}

	/** Lets the chosen cues leave something as it is. */
	leaveOut(name: keyof CueTargets): void {
		this.changeCues({ [name]: undefined });
	}

	/** For a drag: moves the chosen cues by beats from where they are now, however often it is called. */
	startMovingCues(joinKey: string): (beats: number) => void {
		const { show, chosenCues, edited } = this;
		const { level } = this.holder;
		const first = Math.min(...[...chosenCues].map((cue) => cue.beat));
		let latest = level;
		return (beats) => {
			const by = Math.max(-first, beats);
			const later = <Timed extends AnyCue>(cue: Timed): Timed => ({ ...cue, beat: cue.beat + by });
			const moved = withReplacedCues(show, chosenCues, later);
			const next = withShow(level, edited, moved.show);
			this.holder.setLevelFrom(latest, next, joinKey);
			this.chosenCues = this.holder.inLevel(moved.chosen);
			latest = next;
		};
	}

	/** Repeats the chosen cues. May return why that is not possible. */
	repeatCues(every: number, times: number): string | void {
		const clips = chosenClips(this.show, this.chosenCues).flatMap((clip) =>
			repeated([clip.cue], every, times).map((cue): Clip => ({ ...clip, cue }))
		);
		return this.setCues(withAddedCues(this.show, clips));
	}

	/** The cues if some are chosen, else the elements and groups. */
	copy(): void {
		if (this.hasChosenCues) {
			this.cueClips = chosenClips(this.show, this.chosenCues);
			this.copiedThings = undefined;
			return;
		}
		if (this.selected.length > 0) {
			this.copiedThings = { show: this.show, ids: this.selectedIds };
			this.cueClips = [];
		}
	}

	/** Cues go to the beat. Elements have none and lie next to those they are copies of. */
	paste(beat: number): string | void {
		if (this.cueClips.length > 0) {
			return this.pasteCues(beat);
		}
		if (this.copiedThings !== undefined) {
			return this.pasteThings(this.copiedThings);
		}
	}

	/** They may come from another difficulty, whose paths have to come along. */
	private pasteThings({ show: from, ids }: { show: ElementShow; ids: string[] }): string | void {
		const { elements, groups, names } = copiesOfThings(from, ids, newId);
		const paths = { ...from.paths, ...this.show.paths };
		const added = new Set([...outermost(from, ids)].map((id) => names.get(id) as string));
		const moved = withChanged({ elements, groups, paths, stage: [] }, added, (thing) =>
			shifted(thing, copyOffset, paths)
		);
		return this.setAdded({
			show: {
				...this.show,
				paths,
				elements: [...this.all, ...moved.elements],
				groups: [...this.groups, ...moved.groups]
			},
			ids: [...added]
		});
	}

	/** Cues of a single thing go to all chosen ones, others back to the things they are from. */
	private pasteCues(beat: number): string | void {
		const first = Math.min(...this.cueClips.map(({ cue }) => cue.beat));
		const later = beat - first;
		const moved = this.cueClips.map((clip): Clip => ({
			...clip,
			cue: { ...clip.cue, beat: clip.cue.beat + later }
		}));
		const sources = new Set(this.cueClips.map(({ thingId }) => thingId));
		if (sources.size > 1 || sources.has(undefined)) {
			const known = new Set<string | undefined>(thingsOf(this.show).map(({ id }) => id));
			const clips = moved.filter(({ thingId }) => thingId === undefined || known.has(thingId));
			return this.setCues(withAddedCues(this.show, clips));
		}
		const clips = this.selected.flatMap((thing) =>
			moved.map(({ cue }) => ({
				cue: fittingCue(cue, thing, this.show),
				thingId: thing.id
			}))
		);
		return this.setCues(withAddedCues(this.show, clips));
	}

	nameOf(thing: Thing): string {
		if (isGroup(thing)) {
			return `Group of ${thing.members.length}`;
		}
		return kindName(thing.kind);
	}
}

function groupMemberIds({ members }: ElementGroup): string[] {
	return members.map(memberId);
}
