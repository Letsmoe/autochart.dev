/** Turning from one rotation to another the shortest way. Angles are applied around z first, then x, then y. */
import type { Triple } from './model';

const degree = Math.PI / 180;
/** Closer to straight up or down, the turns around y and z cannot be told apart. */
const steepest = 0.9999999;
const leastAngle = 0.0001;

const first = new Float64Array(4);
const second = new Float64Array(4);
const blend = new Float64Array(4);

function writeQuaternion(angles: Float64Array, at: number, result: Float64Array): void {
	const [x, y, z] = [angles[at], angles[at + 1], angles[at + 2]].map(
		(angle) => (angle * degree) / 2
	);
	const [sinX, sinY, sinZ] = [Math.sin(x), Math.sin(y), Math.sin(z)];
	const [cosX, cosY, cosZ] = [Math.cos(x), Math.cos(y), Math.cos(z)];
	result[0] = cosY * sinX * cosZ + sinY * cosX * sinZ;
	result[1] = sinY * cosX * cosZ - cosY * sinX * sinZ;
	result[2] = cosY * cosX * sinZ - sinY * sinX * cosZ;
	result[3] = cosY * cosX * cosZ + sinY * sinX * sinZ;
}

/** x comes out from -90 to 90, y and z from -180 to 180. */
function writeAngles([x, y, z, w]: Float64Array, result: Float64Array, at: number): void {
	const sine = 2 * (w * x - y * z);
	if (Math.abs(sine) > steepest) {
		result[at] = Math.sign(sine) * 90;
		result[at + 1] = (2 * Math.atan2(y, w)) / degree;
		result[at + 2] = 0;
		return;
	}
	result[at] = Math.asin(sine) / degree;
	result[at + 1] = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) / degree;
	result[at + 2] = Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z)) / degree;
}

/** One rotation inside of another as a single one. */
export function combinedRotation(outer: Triple, inner: Triple): Triple {
	writeQuaternion(new Float64Array(outer), 0, first);
	writeQuaternion(new Float64Array(inner), 0, second);
	const [ax, ay, az, aw] = first;
	const [bx, by, bz, bw] = second;
	blend[0] = aw * bx + ax * bw + ay * bz - az * by;
	blend[1] = aw * by - ax * bz + ay * bw + az * bx;
	blend[2] = aw * bz + ax * by - ay * bx + az * bw;
	blend[3] = aw * bw - ax * bx - ay * by - az * bz;
	const angles = new Float64Array(3);
	writeAngles(blend, angles, 0);
	return [angles[0], angles[1], angles[2]];
}

/** Three angles after `atFrom` and `atTo`. A share beyond 0 or 1 goes on in the same direction. */
export function turnShort(
	from: Float64Array,
	atFrom: number,
	to: Float64Array,
	atTo: number,
	share: number,
	result: Float64Array,
	atResult: number
): void {
	writeQuaternion(from, atFrom, first);
	writeQuaternion(to, atTo, second);
	const dot = first.reduce((sum, part, index) => sum + part * second[index], 0);
	const angle = Math.acos(Math.min(1, Math.abs(dot)));
	let [ofFirst, ofSecond] = [1 - share, share];
	if (angle > leastAngle) {
		ofFirst = Math.sin((1 - share) * angle) / Math.sin(angle);
		ofSecond = Math.sin(share * angle) / Math.sin(angle);
	}
	if (dot < 0) {
		ofSecond = -ofSecond;
	}
	for (let part = 0; part < 4; part++) {
		blend[part] = first[part] * ofFirst + second[part] * ofSecond;
	}
	writeAngles(blend, result, atResult);
}
