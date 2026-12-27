import { describe, expect, test } from 'vitest';
import {
	boxAfter,
	emptyHeadsetCode,
	headsetCodeLength,
	withoutBox,
	withTyped
} from '#lib/shared/headsetCode.ts';

const code = [...'ABCD2345'];

describe('the boxes of a headset code', () => {
	test('take one character each, in capitals', () => {
		expect(withTyped(emptyHeadsetCode, 2, 'k')).toEqual(['', '', 'K', '', '', '', '', '']);
		expect(boxAfter(2, 'k')).toBe(3);
	});

	test('take a pasted code with its dash, wherever it is pasted', () => {
		expect(withTyped(emptyHeadsetCode, 0, ' abcd-2345 ')).toEqual(code);
		expect(withTyped(emptyHeadsetCode, 5, 'ABCD-2345')).toEqual(code);
		expect(boxAfter(5, 'ABCD-2345')).toBe(headsetCodeLength);
	});

	test('spread a part of a code from the box on and keep the others', () => {
		expect(withTyped(code, 6, 'XYZ')).toEqual([...'ABCD23XY']);
	});

	test('ignore what no code contains', () => {
		expect(withTyped(code, 3, '-')).toEqual(code);
		expect(boxAfter(3, '-')).toBe(3);
	});

	test('are emptied one by one', () => {
		expect(withoutBox(code, 7)).toEqual([...'ABCD234', '']);
	});
});
