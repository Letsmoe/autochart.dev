/** Difficulty files of version 3. */
import * as fields from './fields';
import { isObject, numberOr, objectList, unknownFields, type JsonObject } from './json';
import type {
	Beatmap,
	ColorBox,
	EventBox,
	EventGroup,
	LightFilter,
	RotationBox,
	TranslationBox
} from './model';

export const v3Keys = [
	'version',
	'bpmEvents',
	'colorNotes',
	'bombNotes',
	'obstacles',
	'sliders',
	'burstSliders',
	'basicBeatmapEvents',
	'colorBoostBeatmapEvents',
	'lightColorEventBoxGroups',
	'lightRotationEventBoxGroups',
	'lightTranslationEventBoxGroups'
];

export function readV3(file: JsonObject): Beatmap {
	const list = <Item>(key: string, known: readonly fields.Field[]) =>
		objectList(file[key], key).map((entry) => fields.decodeFields<Item>(entry, known));
	return {
		bpmEvents: list('bpmEvents', fields.bpmFields),
		notes: list('colorNotes', fields.noteFields),
		bombs: list('bombNotes', fields.bombFields),
		walls: list('obstacles', fields.wallFields),
		arcs: list('sliders', fields.arcFields),
		chains: list('burstSliders', fields.chainFields),
		basicEvents: list('basicBeatmapEvents', fields.basicEventFields),
		boostEvents: objectList(file.colorBoostBeatmapEvents, 'colorBoostBeatmapEvents').map(
			(entry) => ({ beat: numberOr(entry.b, 0), on: numberOr(entry.o, 0) === 1 })
		),
		colorGroups: readGroups(file, 'lightColorEventBoxGroups', readColorBox),
		rotationGroups: readGroups(file, 'lightRotationEventBoxGroups', readRotationBox),
		translationGroups: readGroups(file, 'lightTranslationEventBoxGroups', readTranslationBox),
		unknown: unknownFields(file, v3Keys)
	};
}

function readGroups<Box>(
	file: JsonObject,
	key: string,
	readBox: (box: JsonObject) => Box
): EventGroup<Box>[] {
	return objectList(file[key], key).map((entry) => {
		const group: EventGroup<Box> = {
			beat: numberOr(entry.b, 0),
			group: numberOr(entry.g, 0),
			boxes: objectList(entry.e, key).map(readBox)
		};
		const unknown = unknownFields(entry, ['b', 'g', 'e']);
		if (Object.keys(unknown).length > 0) {
			group.unknown = unknown;
		}
		return group;
	});
}

function readFilter(value: unknown): LightFilter {
	if (!isObject(value)) {
		return fields.decodeFields<LightFilter>({}, fields.filterFields);
	}
	return fields.decodeFields<LightFilter>(value, fields.filterFields);
}

function readBoxWith<Step>(
	box: JsonObject,
	boxFields: readonly fields.Field[],
	stepKey: string,
	stepFields: readonly fields.Field[]
): EventBox<Step> {
	const { f: filter, [stepKey]: steps, ...rest } = box;
	return {
		...fields.decodeFields<Omit<EventBox<Step>, 'filter' | 'steps'>>(rest, boxFields),
		filter: readFilter(filter),
		steps: objectList(steps, stepKey).map((step) => fields.decodeFields<Step>(step, stepFields))
	};
}

function readColorBox(box: JsonObject): ColorBox {
	return readBoxWith(box, fields.colorBoxFields, 'e', fields.colorStepFields);
}

function readRotationBox(box: JsonObject): RotationBox {
	return readBoxWith(box, fields.rotationBoxFields, 'l', fields.rotationStepFields) as RotationBox;
}

function readTranslationBox(box: JsonObject): TranslationBox {
	return readBoxWith(
		box,
		fields.rotationBoxFields,
		'l',
		fields.translationStepFields
	) as TranslationBox;
}
