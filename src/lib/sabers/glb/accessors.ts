/** Reads lists of numbers out of a .glb file. Every offset is checked, since uploads are untrusted. */
import type { JsonObject } from '#lib/level/json.ts';
import { damagedGlb, listOf, type Glb } from './container';

interface NumberType {
	bytes: number;
	read: (view: DataView, offset: number) => number;
	/** What stands for 1 in a normalized list. */
	largest: number;
}

const numberTypes: Record<number, NumberType> = {
	5121: { bytes: 1, read: (view, offset) => view.getUint8(offset), largest: 255 },
	5123: { bytes: 2, read: (view, offset) => view.getUint16(offset, true), largest: 65_535 },
	5125: { bytes: 4, read: (view, offset) => view.getUint32(offset, true), largest: 0xffffffff },
	5126: { bytes: 4, read: (view, offset) => view.getFloat32(offset, true), largest: 1 }
};
const floatType = 5126;
const componentsOf: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3 };
const longestList = 1000;

/** A whole number that is not negative; `fallback` for one that is left out. */
export function wholeNumber(value: unknown, fallback?: number): number {
	if (value === undefined && fallback !== undefined) {
		return fallback;
	}
	if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
		throw damagedGlb();
	}
	return value;
}

export function entryOf(list: JsonObject[], index: unknown): JsonObject {
	const entry = list[wholeNumber(index)];
	if (entry === undefined) {
		throw damagedGlb();
	}
	return entry;
}

export class Accessors {
	private readonly views: JsonObject[];
	private readonly accessors: JsonObject[];

	constructor(private readonly glb: Glb) {
		this.views = listOf(glb.json, 'bufferViews', longestList);
		this.accessors = listOf(glb.json, 'accessors', longestList);
	}

	/** The part of the file a buffer view stands for. */
	bytesOf(viewIndex: unknown): Uint8Array {
		const view = entryOf(this.views, viewIndex);
		const start = wholeNumber(view.byteOffset, 0);
		const end = start + wholeNumber(view.byteLength);
		if (wholeNumber(view.buffer) !== 0 || end > this.glb.binary.length) {
			throw damagedGlb();
		}
		return this.glb.binary.subarray(start, end);
	}

	countOf(index: unknown): number {
		return wholeNumber(entryOf(this.accessors, index).count);
	}

	/**
	 * All numbers one after another. `type` is the glTF name, such as `VEC3`, and `expected` how many of those
	 * there have to be.
	 */
	read(index: unknown, type: string, expected: number): number[] {
		const accessor = entryOf(this.accessors, index);
		const numberType = numberTypes[wholeNumber(accessor.componentType)];
		if (accessor.type !== type || accessor.sparse !== undefined || numberType === undefined) {
			throw damagedGlb();
		}
		if (accessor.count !== expected) {
			throw damagedGlb();
		}
		const bytes = this.bytesOf(accessor.bufferView);
		const components = componentsOf[type];
		const itemBytes = components * numberType.bytes;
		const given = entryOf(this.views, accessor.bufferView).byteStride;
		const stride = wholeNumber(given, itemBytes);
		const first = wholeNumber(accessor.byteOffset, 0);
		const count = wholeNumber(accessor.count);
		if (
			count === 0 ||
			stride < itemBytes ||
			first + (count - 1) * stride + itemBytes > bytes.length
		) {
			throw damagedGlb();
		}
		const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
		let unit = 1;
		if (accessor.normalized === true) {
			unit = numberType.largest;
		}
		return Array.from({ length: count * components }, (_, position) => {
			const item = Math.floor(position / components);
			const offset = first + item * stride + (position % components) * numberType.bytes;
			return numberType.read(view, offset) / unit;
		});
	}

	/** Like `read`, for what has to consist of floating point numbers. */
	readFloats(index: unknown, type: string, expected: number): number[] {
		const numbers = this.read(index, type, expected);
		const { componentType } = entryOf(this.accessors, index);
		if (componentType !== floatType || !numbers.every(Number.isFinite)) {
			throw damagedGlb();
		}
		return numbers;
	}
}
