/** Sparks that a sliding block strikes from its track, in pixels with y pointing down. */
import type { Point } from '#lib/slicing/cutGeometry.ts';

export interface Spark extends Point {
	speedX: number;
	speedY: number;
	/** Seconds left. */
	life: number;
	/** What it began with. */
	lifetime: number;
	/** From 0 to 1, to tell the sparks apart. */
	kind: number;
}

const mostSparks = 260;
const pixelsPerSpark = 1.3;
/** For jumps along the whole track. */
const mostAtOnce = 40;
const gravity = 620;
const longestLife = 0.6;

function between(low: number, high: number): number {
	return low + (high - low) * Math.random();
}

export class SparkShower {
	sparks: Spark[] = [];
	/** Travelled without a spark yet, so that slow drags give some too. */
	private rest = 0;

	/** Strikes sparks all along the way, most of them flying back from where the block goes. */
	strike(from: Point, to: Point): void {
		const distance = Math.hypot(to.x - from.x, to.y - from.y);
		if (distance === 0) return;
		const wanted = (this.rest + distance) / pixelsPerSpark;
		const count = Math.min(mostAtOnce, Math.floor(wanted));
		this.rest = (wanted % 1) * pixelsPerSpark;
		const back = { x: (from.x - to.x) / distance, y: (from.y - to.y) / distance };
		for (let index = 0; index < count; index += 1) {
			const share = Math.random();
			this.sparks.push(
				this.createSpark(
					{ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share },
					back
				)
			);
		}
		this.sparks = this.sparks.slice(-mostSparks);
	}

	move(seconds: number): void {
		for (const spark of this.sparks) {
			spark.life -= seconds;
			spark.speedY += gravity * seconds;
			spark.x += spark.speedX * seconds;
			spark.y += spark.speedY * seconds;
		}
		this.sparks = this.sparks.filter(({ life }) => life > 0);
	}

	private createSpark(at: Point, back: Point): Spark {
		const speed = between(30, 230);
		const lifetime = between(0.3, 1) * longestLife;
		return {
			...at,
			speedX: back.x * speed + between(-45, 45),
			speedY: back.y * speed + between(-190, 50),
			life: lifetime,
			lifetime,
			kind: Math.random()
		};
	}
}
