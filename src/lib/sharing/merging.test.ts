import { describe, expect, it } from 'vitest';
import { newElement } from '#lib/elements/kinds.ts';
import type { ElementShow, Thing } from '#lib/elements/model.ts';
import { showOf, withShow } from '#lib/elements/showFiles.ts';
import { addDifficulty, missingNames, removeDifficulty } from '#lib/editor/difficulties.ts';
import {
	insert,
	listNames,
	listOf,
	move,
	paste,
	copy,
	remove,
	setValues
} from '#lib/editor/operations.ts';
import {
	thingsOf,
	withChanged,
	withMembers,
	withoutThings,
	grouped
} from '#lib/editor/showEditing.ts';
import { retime } from '#lib/editor/tempoGrid.ts';
import {
	emptyBeatmap,
	handmadeShare,
	LevelError,
	recordOf,
	withRecord,
	type Beatmap,
	type Level,
	type LevelObject
} from '#lib/level/index.ts';
import { SharedHistory } from './history';
import { isSame } from './json';
import type { Operation } from './operations';
import { SharedSession, type ConfirmedChange, type SentChange } from './session';
import {
	applyOperations,
	changeBetween,
	packLevel,
	sharedTempo,
	shareLevel,
	unpackLevel,
	type SharedLevel
} from './sharedLevel';

/** Always the same numbers for one seed, so that a failure can be repeated. */
function randomNumbers(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
		mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
	};
}

function note(beat: number, x = 0) {
	return { beat, x, y: 0, color: 0, direction: 1, angleOffset: 0 };
}

function sampleShow(): ElementShow {
	const first = { ...newElement('ring', 'ring'), cues: [{ beat: 1, brightness: 0 }] };
	const second = newElement('bar', 'bar');
	const group = { id: 'group', members: ['ring', 'bar'] };
	return {
		elements: [first, second],
		groups: [group],
		paths: {},
		stage: [{ beat: 0, brightness: 0 }]
	};
}

function sampleLevel(noteCount = 12): Level {
	const beatmap: Beatmap = {
		...emptyBeatmap(),
		notes: Array.from({ length: noteCount }, (_, index) => note(index, index % 4)),
		basicEvents: [{ beat: 0, type: 1, value: 1, floatValue: 1 }]
	};
	const difficulty = {
		characteristic: 'Standard',
		noteJumpSpeed: 15,
		noteJumpOffset: 0,
		environmentIndex: 0,
		colorSchemeIndex: 0,
		fileName: '',
		unknown: {}
	};
	const elements = sampleShow();
	return {
		info: {
			songName: 'Song',
			songSubName: '',
			songAuthorName: '',
			levelAuthorName: '',
			beatsPerMinute: 120,
			previewStartTime: 0,
			previewDuration: 10,
			songFileName: 'song.egg',
			coverFileName: 'cover.png',
			environmentName: 'DefaultEnvironment',
			allDirectionsEnvironmentName: 'GlassDesertEnvironment',
			environmentNames: [],
			colorSchemes: [],
			songTimeOffset: 0,
			shuffle: 0,
			shufflePeriod: 0.5,
			unknown: {}
		},
		difficulties: [
			{ ...difficulty, name: 'Expert', beatmap, elements },
			{ ...difficulty, name: 'ExpertPlus', beatmap: { ...beatmap }, elements }
		],
		files: new Map([['song.egg', new Uint8Array([1])]])
	};
}

function contentOf(shared: SharedLevel): unknown {
	return JSON.parse(JSON.stringify(packLevel(shared)));
}

function withBeatmap(level: Level, index: number, beatmap: Beatmap): Level {
	const difficulty = { ...level.difficulties[index], beatmap };
	return { ...level, difficulties: level.difficulties.with(index, difficulty) };
}

/** Where two contents are not the same, for the message of a failed test. */
function firstDifference(first: unknown, second: unknown, place = ''): string {
	if (isSame(first, second)) {
		return '';
	}
	const isDeep = [first, second].every((value) => typeof value === 'object' && value !== null);
	if (!isDeep) {
		return `${place}: ${JSON.stringify(first)} and ${JSON.stringify(second)}`;
	}
	const [one, other] = [first, second] as Record<string, unknown>[];
	const name = [...Object.keys(one), ...Object.keys(other)].find(
		(key) => !isSame(one[key], other[key])
	);
	return firstDifference(one[String(name)], other[String(name)], `${place}/${name}`);
}

function expectSame(first: SharedLevel, second: SharedLevel): void {
	expect(firstDifference(contentOf(first), contentOf(second))).toBe('');
}

type Random = () => number;
type Edit = (level: Level, random: Random) => Level;

function someOf(items: LevelObject[], random: Random): Set<LevelObject> {
	return new Set(items.filter(() => random() < 0.25));
}

function editBeatmap(change: (beatmap: Beatmap, random: Random) => Beatmap): Edit {
	return (level, random) => {
		const index = Math.floor(random() * level.difficulties.length);
		return withBeatmap(level, index, change(level.difficulties[index].beatmap, random));
	};
}

function allObjects(beatmap: Beatmap): LevelObject[] {
	return listNames.flatMap((name) => listOf(beatmap, name));
}

function editShow(change: (show: ElementShow, random: Random) => ElementShow): Edit {
	return (level, random) => {
		const target = level.difficulties[Math.floor(random() * level.difficulties.length)];
		const targets = level.difficulties.filter(
			(other) => other === target || (random() < 0.5 && other.elements === target.elements)
		);
		return withShow(level, targets, change(showOf(target), random));
	};
}

function someIds(show: ElementShow, random: Random): string[] {
	return thingsOf(show)
		.map(({ id }) => id)
		.filter(() => random() < 0.3);
}

const edits: Edit[] = [
	editBeatmap((beatmap, random) => {
		const added = [note(Math.floor(random() * 16), Math.floor(random() * 4)), note(3)];
		return insert(beatmap, 'notes', added).beatmap;
	}),
	editBeatmap((beatmap, random) => remove(beatmap, someOf(allObjects(beatmap), random)).beatmap),
	editBeatmap((beatmap, random) => {
		const beats = Math.floor(random() * 5) - 2;
		return move(beatmap, someOf(allObjects(beatmap), random), beats, 1, 0).beatmap;
	}),
	editBeatmap((beatmap, random) => {
		return setValues(beatmap, someOf(beatmap.notes, random), { color: 1 }).beatmap;
	}),
	editBeatmap((beatmap, random) => {
		const clipping = copy(beatmap, someOf(allObjects(beatmap), random));
		if (clipping === undefined) {
			return beatmap;
		}
		return paste(beatmap, clipping, Math.floor(random() * 16)).beatmap;
	}),
	editBeatmap((beatmap, random) => {
		const record = recordOf(beatmap) || [];
		const kept = record.filter(() => random() < 0.8);
		const added = { milliseconds: Math.floor(random() * 9000), shape: 3 };
		return withRecord(beatmap, [...kept, added]);
	}),
	(level, random) => {
		const info = { ...level.info, songName: `Song ${random()}` };
		return { ...level, info };
	},
	(level, random) => ({ ...level, info: { ...level.info, previewStartTime: random() } }),
	(level, random) => {
		const [name] = missingNames(level);
		if (name === undefined) {
			return level;
		}
		return addDifficulty(level, name, level.difficulties[Math.floor(random() * 2)]);
	},
	(level, random) => {
		return removeDifficulty(level, level.difficulties[Math.floor(random() * 4)]);
	},
	editShow((show, random) => {
		const element = newElement('box', `box${random()}`);
		return { ...show, elements: [...show.elements, element] };
	}),
	editShow((show, random) => withoutThings(show, someIds(show, random))),
	editShow((show, random) => {
		const cue = { beat: Math.floor(random() * 8), brightness: random() };
		const change = (thing: Thing) => {
			const cues = [...(thing.cues || []), cue].map((one) => ({ ...one }));
			return { ...thing, cues: cues.sort((first, second) => first.beat - second.beat) };
		};
		return withChanged(show, new Set(someIds(show, random)), change);
	}),
	editShow((show, random) => grouped(show, someIds(show, random), `group${random()}`)),
	editShow((show, random) => {
		const [group] = show.groups;
		if (group === undefined) {
			return show;
		}
		return withMembers(show, group.id, someIds({ ...show, groups: [] }, random));
	})
];

interface TestServer {
	state: SharedLevel;
	log: ConfirmedChange[];
	handled: Map<string, number>;
}

class Person {
	readonly history = new SharedHistory();
	readonly session: SharedSession;

	constructor(
		readonly name: string,
		private readonly server: TestServer
	) {
		const own = unpackLevel(contentOf(server.state), new Uint8Array([1]));
		this.session = new SharedSession(name, own, 0);
	}

	edit(change: Edit, random: Random): void {
		const { operations, shared } = changeBetween(
			this.session.view,
			change(this.session.view.level, random)
		);
		this.history.push(operations, '');
		this.session.add(operations, shared);
	}

	step(direction: 'undo' | 'redo'): void {
		const { view } = this.session;
		const operations = this.history[direction](view);
		this.session.add(operations, applyOperations(view, operations));
	}

	/** What the server gets, though its answer may be lost. */
	send(): void {
		const waiting = JSON.parse(JSON.stringify(this.session.unconfirmed)) as SentChange[];
		for (const { sequence, operations } of waiting) {
			if (sequence > (this.server.handled.get(this.name) || 0)) {
				this.accept(sequence, operations);
			}
		}
	}

	private accept(sequence: number, operations: Operation[]): void {
		const { server } = this;
		server.handled.set(this.name, sequence);
		try {
			server.state = applyOperations(server.state, operations);
		} catch (failure) {
			expect(failure).toBeInstanceOf(LevelError);
			return;
		}
		server.log.push({ revision: server.log.length + 1, client: this.name, sequence, operations });
	}

	/** At most so many of the changes that wait. */
	receive(count: number): void {
		for (const change of this.server.log.slice(this.session.revision).slice(0, count)) {
			const received = JSON.parse(JSON.stringify(change)) as ConfirmedChange;
			if (change.client === this.name) {
				delete received.operations;
			}
			this.session.receive(received);
		}
	}

	/** Also learns which changes were refused. */
	finish(): void {
		this.receive(Infinity);
		this.session.settle(this.server.handled.get(this.name) || 0);
	}

	reload(): void {
		const waiting = this.session.unconfirmed;
		const { server, session } = this;
		session.restart(unpackLevel(contentOf(server.state), new Uint8Array([1])), server.log.length);
		session.settle(server.handled.get(this.name) || 0);
		expect(waiting.length).toBeGreaterThanOrEqual(session.unconfirmed.length);
	}
}

function pick<Item>(items: Item[], random: Random): Item {
	return items[Math.floor(random() * items.length)];
}

function act(person: Person, random: Random): void {
	const choice = random();
	if (choice < 0.5) {
		person.edit(pick(edits, random), random);
	} else if (choice < 0.62) {
		person.step('undo');
	} else if (choice < 0.68) {
		person.step('redo');
	} else if (choice < 0.82) {
		person.send();
	} else if (choice < 0.97) {
		person.receive(Math.ceil(random() * 4));
	} else {
		person.reload();
	}
}

function startServer(level: Level): TestServer {
	return { state: shareLevel(level), log: [], handled: new Map() };
}

function finishAll(people: Person[]): void {
	people.forEach((person) => person.send());
	people.forEach((person) => person.finish());
}

describe('changes of several people', () => {
	it.each(Array.from({ length: 200 }, (_, index) => index))(
		'lead to the same level for everybody (%i)',
		(seed) => {
			const random = randomNumbers(seed);
			const server = startServer(sampleLevel());
			const people = ['a', 'b', 'c'].map((name) => new Person(name, server));
			for (let step = 0; step < 120; step += 1) {
				act(pick(people, random), random);
			}
			finishAll(people);
			for (const { session } of people) {
				expect(session.unconfirmed).toEqual([]);
				expectSame(session.view, server.state);
			}
		}
	);

	it('are found out so that applying them gives the edited level', () => {
		for (let seed = 0; seed < 300; seed += 1) {
			const random = randomNumbers(seed);
			let shared = shareLevel(sampleLevel());
			for (let step = 0; step < 12; step += 1) {
				const next = pick(edits, random)(shared.level, random);
				const change = changeBetween(shared, next);
				const sent = JSON.parse(JSON.stringify(change.operations)) as Operation[];
				const applied = applyOperations(shared, sent);
				expectSame(applied, change.shared);
				shared = change.shared;
			}
		}
	});
});

function pair(level = sampleLevel()): [Person, Person, TestServer] {
	const server = startServer(level);
	return [new Person('a', server), new Person('b', server), server];
}

function firstNotes(person: Person) {
	return person.session.view.level.difficulties[0].beatmap.notes;
}

describe('two people', () => {
	it('keep both of their changes to one note', () => {
		const [first, second] = pair();
		const changeNote = (values: object): Edit =>
			editBeatmapAt(
				0,
				(beatmap) => setValues(beatmap, new Set([beatmap.notes[2]]), values).beatmap
			);
		first.edit(changeNote({ color: 1 }), Math.random);
		second.edit(changeNote({ direction: 5 }), Math.random);
		finishAll([first, second]);
		expect(firstNotes(first)[2]).toMatchObject({ color: 1, direction: 5 });
		expect(firstNotes(second)[2]).toMatchObject({ color: 1, direction: 5 });
	});

	it('only undo what they did themselves', () => {
		const [first, second] = pair();
		first.edit(
			editBeatmapAt(0, (beatmap) => insert(beatmap, 'notes', [note(20)]).beatmap),
			Math.random
		);
		finishAll([first, second]);
		second.edit(
			editBeatmapAt(0, (beatmap) => insert(beatmap, 'notes', [note(21)]).beatmap),
			Math.random
		);
		finishAll([first, second]);
		first.step('undo');
		finishAll([first, second]);
		expect(firstNotes(second).map(({ beat }) => beat)).not.toContain(20);
		expect(firstNotes(second).map(({ beat }) => beat)).toContain(21);
		first.step('redo');
		finishAll([first, second]);
		expect(firstNotes(second).map(({ beat }) => beat)).toContain(20);
	});

	it('do not lose work on a note when the one who placed it undoes that', () => {
		const [first, second] = pair();
		first.edit(
			editBeatmapAt(0, (beatmap) => insert(beatmap, 'notes', [note(20)]).beatmap),
			Math.random
		);
		finishAll([first, second]);
		const recolor = editBeatmapAt(0, (beatmap) => {
			const placed = beatmap.notes.filter(({ beat }) => beat === 20);
			return setValues(beatmap, new Set(placed), { color: 1 }).beatmap;
		});
		second.edit(recolor, Math.random);
		finishAll([first, second]);
		first.step('undo');
		expect(firstNotes(first).at(-1)).toMatchObject({ beat: 20, color: 1 });
	});

	it('keep what both had generated on record', () => {
		const [first, second] = pair();
		const generate = (milliseconds: number): Edit =>
			editBeatmapAt(0, (beatmap) =>
				withRecord(beatmap, [...(recordOf(beatmap) || []), { milliseconds, shape: 1 }])
			);
		first.edit(generate(1000), Math.random);
		second.edit(generate(2000), Math.random);
		finishAll([first, second]);
		const { level } = first.session.view;
		const moments = recordOf(level.difficulties[0].beatmap)?.map(
			({ milliseconds }) => milliseconds
		);
		expect(moments).toEqual([1000, 2000]);
		expect(handmadeShare(level)).toBe(handmadeShare(second.session.view.level));
	});

	it('can change the beat grid while the other one places notes', () => {
		const [first, second, server] = pair();
		second.edit(
			editBeatmapAt(0, (beatmap) => insert(beatmap, 'notes', [note(20)]).beatmap),
			Math.random
		);
		second.send();
		const { view } = first.session;
		const before = sharedTempo(view);
		const grid = sharedTempo(
			shareLevel(retime(structuredClone(view.level), { beatsPerMinute: 60, firstBeatSeconds: 0 }))
		);
		const operation: Operation = { kind: 'tempo', to: grid, was: before };
		first.history.push([operation], '');
		first.session.add([operation], applyOperations(view, [operation]));
		finishAll([first, second]);
		expect(firstNotes(first).at(-1)?.beat).toBe(10);
		expectSame(second.session.view, server.state);
		first.step('undo');
		expect(firstNotes(first).at(-1)?.beat).toBe(20);
	});
});

function editBeatmapAt(index: number, change: (beatmap: Beatmap) => Beatmap): Edit {
	return (level) => withBeatmap(level, index, change(level.difficulties[index].beatmap));
}
