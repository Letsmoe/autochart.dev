/** Splits short pieces of sound into their frequencies. */

/** Cosine terms of a window that fades a piece in and out, so that its ends make no sound of their own. */
export const hannWindow = [0.5, -0.5];

function windowShares(size: number, terms: number[]): Float32Array {
	return Float32Array.from({ length: size }, (_, index) =>
		terms.reduce(
			(sum, term, order) => sum + term * Math.cos((2 * Math.PI * order * index) / size),
			0
		)
	);
}

/** Where each sample goes before the pieces are put together, the bits of its index reversed. */
function reversedOrder(size: number): Uint32Array {
	const order = new Uint32Array(size);
	for (let index = 1; index < size; index++) {
		order[index] = order[index >> 1] >> 1;
		if (index % 2 === 1) {
			order[index] += size / 2;
		}
	}
	return order;
}

export class FourierTransform {
	private readonly shares: Float32Array;
	private readonly order: Uint32Array;
	private readonly cosines: Float32Array;
	private readonly sines: Float32Array;
	private readonly real: Float32Array;
	private readonly imaginary: Float32Array;

	/** `size` is a power of two. */
	constructor(
		readonly size: number,
		windowTerms = hannWindow
	) {
		const angles = Array.from({ length: size / 2 }, (_, index) => (-2 * Math.PI * index) / size);
		this.shares = windowShares(size, windowTerms);
		this.order = reversedOrder(size);
		this.cosines = Float32Array.from(angles, Math.cos);
		this.sines = Float32Array.from(angles, Math.sin);
		this.real = new Float32Array(size);
		this.imaginary = new Float32Array(size);
	}

	/**
	 * Writes how strong each of `size / 2` frequencies is, squared; a full sine is 0.25 with the Hann window.
	 * Outside of the samples there is silence.
	 */
	powers(samples: Float32Array, first: number, result: Float32Array): void {
		const { size, real, imaginary, order, shares } = this;
		for (let index = 0; index < size; index++) {
			const place = first + order[index];
			real[index] = 0;
			imaginary[index] = 0;
			if (place >= 0 && place < samples.length) {
				real[index] = samples[place] * shares[order[index]];
			}
		}
		for (let half = 1; half < size; half *= 2) {
			this.joinPieces(half);
		}
		const scale = 4 / size ** 2;
		for (let index = 0; index < size / 2; index++) {
			result[index] = scale * (real[index] ** 2 + imaginary[index] ** 2);
		}
	}

	/** Makes pieces of twice the length out of neighbours of length `half`. */
	private joinPieces(half: number): void {
		for (let start = 0; start < this.size; start += 2 * half) {
			this.joinPair(start, half);
		}
	}

	private joinPair(start: number, half: number): void {
		const { real, imaginary, cosines, sines, size } = this;
		const angleStep = size / (2 * half);
		for (let index = 0; index < half; index++) {
			const [near, far] = [start + index, start + index + half];
			const [cosine, sine] = [cosines[index * angleStep], sines[index * angleStep]];
			const turnedReal = real[far] * cosine - imaginary[far] * sine;
			const turnedImaginary = real[far] * sine + imaginary[far] * cosine;
			real[far] = real[near] - turnedReal;
			imaginary[far] = imaginary[near] - turnedImaginary;
			real[near] += turnedReal;
			imaginary[near] += turnedImaginary;
		}
	}
}
