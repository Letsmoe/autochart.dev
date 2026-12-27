/** The easing curves by the level format's numbers. */
type Curve = (share: number) => number;

const backOvershoot = 1.70158;

function inBack(share: number): number {
	return (backOvershoot + 1) * share ** 3 - backOvershoot * share ** 2;
}

function outBounce(share: number): number {
	const scale = 7.5625;
	if (share < 1 / 2.75) {
		return scale * share ** 2;
	}
	if (share < 2 / 2.75) {
		return scale * (share - 1.5 / 2.75) ** 2 + 0.75;
	}
	if (share < 2.5 / 2.75) {
		return scale * (share - 2.25 / 2.75) ** 2 + 0.9375;
	}
	return scale * (share - 2.625 / 2.75) ** 2 + 0.984375;
}

function outElastic(share: number): number {
	if (share <= 0 || share >= 1) {
		return share;
	}
	return 2 ** (-10 * share) * Math.sin(((share * 10 - 0.75) * 2 * Math.PI) / 3) + 1;
}

const out = (curve: Curve): Curve => {
	return (share) => 1 - curve(1 - share);
};

const inOut = (curve: Curve): Curve => {
	return (share) => {
		if (share < 0.5) {
			return curve(share * 2) / 2;
		}
		return 1 - curve((1 - share) * 2) / 2;
	};
};

const quadratic: Curve = (share) => share ** 2;
const sine: Curve = (share) => 1 - Math.cos((share * Math.PI) / 2);
const cubic: Curve = (share) => share ** 3;
const quartic: Curve = (share) => share ** 4;
const quintic: Curve = (share) => share ** 5;
function exponential(share: number): number {
	if (share <= 0) {
		return 0;
	}
	return 2 ** (10 * share - 10);
}
const circular: Curve = (share) => 1 - Math.sqrt(1 - share ** 2);
const elastic = out(outElastic);
const bounce = out(outBounce);

const families = [
	quadratic,
	sine,
	cubic,
	quartic,
	quintic,
	exponential,
	circular,
	inBack,
	elastic,
	bounce
];

/** 0 is linear; from 1 on each family comes as in, out and both, except quadratic's first number. */
function curveOf(easing: number): Curve | undefined {
	if (easing < 1) {
		return undefined;
	}
	const family = families[Math.floor((easing - 1) / 3)];
	if (family === undefined) {
		return undefined;
	}
	const variants = [family, out(family), inOut(family)];
	return variants[(easing - 1) % 3];
}

export function eased(easing: number, share: number): number {
	const curve = curveOf(easing);
	if (curve === undefined) {
		return share;
	}
	return curve(share);
}
