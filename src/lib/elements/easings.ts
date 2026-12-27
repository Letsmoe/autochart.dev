/** How a value gets from one point to the next: the curves of Noodle Extensions and Chroma. */

export type Curve = (share: number) => number;

const quarterTurn = Math.PI / 2;

/** The lowest of four parabolas, one for each bounce. */
function bounceOut(share: number): number {
	return Math.min(
		(121 / 16) * share * share,
		(363 / 40) * (share - 6 / 11) ** 2 + 7 / 10,
		(4356 / 361) * (share - 179 / 220) ** 2 + 91 / 100,
		(54 / 5) * (share - 19 / 20) ** 2 + 973 / 1000
	);
}

/** Those that begin slowly; the others follow from them. */
const inward = {
	Sine: (share: number) => 1 - Math.cos(quarterTurn * share),
	Quad: (share: number) => share ** 2,
	Cubic: (share: number) => share ** 3,
	Quart: (share: number) => share ** 4,
	Quint: (share: number) => share ** 5,
	Expo: (share: number) => (2 ** (10 * share) - 1) / 1023,
	Circ: (share: number) => 1 - Math.sqrt(Math.max(0, 1 - share * share)),
	Back: (share: number) => share ** 3 - share * Math.sin(share * Math.PI),
	Elastic: (share: number) => Math.sin(13 * quarterTurn * share) * 2 ** (10 * (share - 1)),
	Bounce: (share: number) => 1 - bounceOut(1 - share)
};

type CurveName = keyof typeof inward;
export type EasingName = 'linear' | 'step' | `${'in' | 'out' | 'inOut'}${CurveName}`;

function outOf(into: Curve): Curve {
	return (share) => 1 - into(1 - share);
}

function inOutOf(into: Curve): Curve {
	return (share) => {
		if (share < 0.5) {
			return into(2 * share) / 2;
		}
		return 1 - into(2 - 2 * share) / 2;
	};
}

const curves = new Map<string, Curve>([
	['linear', (share) => share],
	['step', Math.floor]
]);
for (const [name, into] of Object.entries(inward)) {
	curves.set(`in${name}`, into);
	curves.set(`out${name}`, outOf(into));
	curves.set(`inOut${name}`, inOutOf(into));
}

export const easingNames = [...curves.keys()] as EasingName[];

/** In the order of `easingNames`. */
export const allCurves = [...curves.values()];

export function isEasing(name: unknown): name is EasingName {
	return typeof name === 'string' && curves.has(name);
}

/** From 0 to 1; both ends are exact whatever the curve. */
export function curveOf(name: EasingName): Curve {
	return curves.get(name) as Curve;
}
