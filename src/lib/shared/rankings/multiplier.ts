/** How the game multiplies the points of cuts. */
const highestMultiplier = 8;

/** Doubles with a run of hits, halves with every mistake. */
export class Multiplier {
	value = 1;
	private progress = 0;

	hit(): number {
		if (this.value === highestMultiplier) return this.value;
		this.progress++;
		if (this.progress >= this.value * 2) {
			this.value *= 2;
			this.progress = 0;
		}
		return this.value;
	}

	mistake(): void {
		this.progress = 0;
		this.value = Math.max(1, this.value / 2);
	}
}
