import { describe, expect, it } from 'vitest';
import { SparkShower } from './sparkShower';

const start = { x: 0, y: 0 };

describe('the sparks of a slider', () => {
	it('come from the way that was travelled and fly back from it', () => {
		const shower = new SparkShower();
		shower.strike(start, { x: 60, y: 0 });

		expect(shower.sparks.length).toBeGreaterThan(10);
		expect(shower.sparks.every(({ x }) => x >= 0 && x <= 60)).toBe(true);
		const speeds = shower.sparks.map(({ speedX }) => speedX);
		expect(speeds.reduce((sum, speed) => sum + speed, 0)).toBeLessThan(0);
	});

	it('are none while the block rests, and add up at slow drags', () => {
		const shower = new SparkShower();
		shower.strike(start, start);
		expect(shower.sparks).toEqual([]);

		for (let x = 0; x < 20; x += 1) {
			shower.strike({ x, y: 0 }, { x: x + 1, y: 0 });
		}
		expect(shower.sparks.length).toBeGreaterThan(5);
	});

	it('fall and go out', () => {
		const shower = new SparkShower();
		shower.strike(start, { x: 60, y: 0 });
		const [spark] = shower.sparks;
		const { speedY } = spark;
		shower.move(0.1);
		expect(spark.speedY).toBeGreaterThan(speedY);
		shower.move(1);
		expect(shower.sparks).toEqual([]);
	});

	it('do not pile up', () => {
		const shower = new SparkShower();
		for (let count = 0; count < 100; count += 1) {
			shower.strike(start, { x: 500, y: 0 });
		}
		expect(shower.sparks.length).toBeLessThan(300);
	});
});
