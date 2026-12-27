/** Difficulty files as the game accepts them: version 3.3.0. */
import * as fields from './fields';
import type { JsonObject } from './json';
import type { Beatmap, EventBox, EventGroup } from './model';

export function writeV3(beatmap: Beatmap): JsonObject {
	const list = (items: { beat: number }[], known: readonly fields.Field[]) =>
		inBeatOrder(items).map((item) => fields.encodeFields(item, known));
	return {
		// Keys of the format that the model has nothing for; values kept from a read file replace them.
		rotationEvents: [],
		waypoints: [],
		basicEventTypesWithKeywords: { d: [] },
		useNormalEventsAsCompatibleEvents: true,
		...beatmap.unknown,
		version: '3.3.0',
		bpmEvents: list(beatmap.bpmEvents, fields.bpmFields),
		colorNotes: list(beatmap.notes, fields.noteFields),
		bombNotes: list(beatmap.bombs, fields.bombFields),
		obstacles: list(beatmap.walls, fields.wallFields),
		sliders: list(beatmap.arcs, fields.arcFields),
		burstSliders: list(beatmap.chains, fields.chainFields),
		basicBeatmapEvents: list(beatmap.basicEvents, fields.basicEventFields),
		colorBoostBeatmapEvents: inBeatOrder(beatmap.boostEvents).map((event) => ({
			b: event.beat,
			o: event.on
		})),
		lightColorEventBoxGroups: groups(beatmap.colorGroups, (box) =>
			boxJson(box, fields.colorBoxFields, 'e', fields.colorStepFields)
		),
		lightRotationEventBoxGroups: groups(beatmap.rotationGroups, (box) =>
			boxJson(box, fields.rotationBoxFields, 'l', fields.rotationStepFields)
		),
		lightTranslationEventBoxGroups: groups(beatmap.translationGroups, (box) =>
			boxJson(box, fields.rotationBoxFields, 'l', fields.translationStepFields)
		)
	};
}

function inBeatOrder<Item extends { beat: number }>(items: Item[]): Item[] {
	return [...items].sort((first, second) => first.beat - second.beat);
}

function groups<Box>(events: EventGroup<Box>[], boxToJson: (box: Box) => JsonObject): JsonObject[] {
	return inBeatOrder(events).map((event) => ({
		...event.unknown,
		b: event.beat,
		g: event.group,
		e: event.boxes.map(boxToJson)
	}));
}

function boxJson(
	box: EventBox<object>,
	boxFields: readonly fields.Field[],
	stepKey: string,
	stepFields: readonly fields.Field[]
): JsonObject {
	return {
		...fields.encodeFields(box, boxFields),
		f: fields.encodeFields(box.filter, fields.filterFields),
		[stepKey]: box.steps.map((step) => fields.encodeFields(step, stepFields))
	};
}
