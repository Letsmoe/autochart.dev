/** Lets a range input give off sparks where its block is dragged along. */
import type { Attachment } from 'svelte/attachments';
import type { Point } from '#lib/slicing/cutGeometry.ts';
import { SparkShower, type Spark } from './sparkShower';

/** How far sparks fly beyond the track. */
const margin = 110;
const longestFrameSeconds = 0.05;
const streakSeconds = 0.03;
/** The colours of the sabers and white heat. */
const colors = ['#ff2d8e', '#1fd0ff', '#ffffff'];

function middleOf(element: HTMLElement): Point {
	const { left, top, width, height } = element.getBoundingClientRect();
	return { x: left + width / 2, y: top + height / 2 };
}

function drawSpark(context: CanvasRenderingContext2D, spark: Spark): void {
	const heat = spark.life / spark.lifetime;
	context.strokeStyle = colors[Math.floor(spark.kind * colors.length)];
	context.beginPath();
	context.moveTo(spark.x, spark.y);
	context.lineTo(spark.x - spark.speedX * streakSeconds, spark.y - spark.speedY * streakSeconds);
	context.globalAlpha = heat * 0.4;
	context.lineWidth = 5;
	context.stroke();
	context.globalAlpha = Math.sqrt(heat);
	context.lineWidth = 2;
	context.stroke();
}

/** One drag, until its last spark is out. */
class SparkingDrag {
	private readonly canvas = document.createElement('canvas');
	private readonly context = this.canvas.getContext('2d');
	private readonly shower = new SparkShower();
	private readonly corner: Point;
	private readonly size: { width: number; height: number };
	private last: Point;
	private lastTime = performance.now();
	private frame = 0;
	private isHeld = true;

	constructor(
		input: HTMLElement,
		private readonly block: HTMLElement
	) {
		const { left, top, width, height } = input.getBoundingClientRect();
		this.corner = { x: left - margin, y: top - margin };
		this.size = { width: width + 2 * margin, height: height + 2 * margin };
		this.last = middleOf(block);
		this.show();
		this.frame = requestAnimationFrame(this.draw);
	}

	letGo(): void {
		this.isHeld = false;
	}

	end(): void {
		cancelAnimationFrame(this.frame);
		this.canvas.remove();
	}

	/** As a popover it lies above dialogs and other popovers, and no scrolling box clips it. */
	private show(): void {
		const { canvas, corner, size } = this;
		canvas.className = 'drag-sparks';
		canvas.popover = 'manual';
		canvas.setAttribute('aria-hidden', 'true');
		canvas.width = size.width * devicePixelRatio;
		canvas.height = size.height * devicePixelRatio;
		canvas.style.left = `${corner.x}px`;
		canvas.style.top = `${corner.y}px`;
		canvas.style.width = `${size.width}px`;
		canvas.style.height = `${size.height}px`;
		document.body.append(canvas);
		canvas.showPopover();
	}

	private readonly draw = (time: number): void => {
		const seconds = Math.min(longestFrameSeconds, Math.max(0, (time - this.lastTime) / 1000));
		this.lastTime = time;
		this.shower.move(seconds);
		if (this.isHeld) {
			const middle = middleOf(this.block);
			this.shower.strike(this.last, middle);
			this.last = middle;
		}
		if (!this.isHeld && this.shower.sparks.length === 0) {
			this.end();
			return;
		}
		this.paint();
		this.frame = requestAnimationFrame(this.draw);
	};

	private paint(): void {
		const { context, corner, size } = this;
		if (context === null) return;
		context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
		context.clearRect(0, 0, size.width, size.height);
		context.translate(-corner.x, -corner.y);
		context.globalCompositeOperation = 'lighter';
		context.lineCap = 'round';
		this.shower.sparks.forEach((spark) => drawSpark(context, spark));
	}
}

/** For the range input; `getBlock` gives the visible block that follows its value. */
export function dragSparks(getBlock: () => HTMLElement): Attachment<HTMLInputElement> {
	return (input) => {
		let drag: SparkingDrag | undefined;

		function start(event: PointerEvent): void {
			if (event.button !== 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
			drag?.end();
			drag = new SparkingDrag(input, getBlock());
		}

		function letGo(): void {
			drag?.letGo();
		}

		input.addEventListener('pointerdown', start);
		window.addEventListener('pointerup', letGo);
		window.addEventListener('pointercancel', letGo);
		return () => {
			input.removeEventListener('pointerdown', start);
			window.removeEventListener('pointerup', letGo);
			window.removeEventListener('pointercancel', letGo);
			drag?.end();
		};
	};
}
