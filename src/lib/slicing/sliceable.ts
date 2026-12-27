/**
 * Lets the pointer cut a link or button in two.
 *
 * Moving over the element cuts it along the pointer's way, and it closes again when the pointer
 * leaves. Pressing it, or dragging through it from outside with the button held, uses it.
 *
 * The element needs a child with `data-face` that holds everything visible; the halves are copies of
 * it. Their looks are in `layout.css` under "Cut buttons".
 */
import { cutRectangle, type Point, type RectangleCut } from './cutGeometry';
import { announceCut, isBladeDrawn, type Cut } from './cutSignal';

/** The blade needs this long to get to the button. */
const bladeDelayMilliseconds = 70;
const healMilliseconds = 200;
const flightMilliseconds = 450;
/** A drag has to cross this share of the shorter side to count as a slice. */
const sliceShare = 0.5;

let lastPointer: Point | undefined;

/** Has to be told about every pointer movement, to know the direction of a cut. */
export function followPointer(event: PointerEvent): void {
	lastPointer = { x: event.clientX, y: event.clientY };
}

function directionOf(event: PointerEvent): Point {
	if (lastPointer === undefined) return { x: 0, y: 0 };
	return { x: event.clientX - lastPointer.x, y: event.clientY - lastPointer.y };
}

function clipPath(corners: Point[]): string {
	return `polygon(${corners.map(({ x, y }) => `${x}px ${y}px`).join(', ')})`;
}

/** A copy of the face that shows only one side of the cut. */
function createHalf(face: HTMLElement, cut: RectangleCut, side: 0 | 1): HTMLElement {
	const half = face.cloneNode(true) as HTMLElement;
	const away = side * 2 - 1;
	half.removeAttribute('data-face');
	half.setAttribute('aria-hidden', 'true');
	half.classList.add('cut-half');
	half.style.clipPath = clipPath(cut.halves[side]);
	half.style.setProperty('--away-x', String(cut.normal.x * away));
	half.style.setProperty('--away-y', String(cut.normal.y * away));
	half.style.setProperty('--away-turn', String(away));
	return half;
}

/** The hot line the blade leaves. */
function createGlow({ from, to }: RectangleCut): HTMLElement {
	const glow = document.createElement('span');
	glow.className = 'cut-glow';
	glow.style.left = `${from.x}px`;
	glow.style.top = `${from.y}px`;
	glow.style.width = `${Math.hypot(to.x - from.x, to.y - from.y)}px`;
	glow.style.rotate = `${Math.atan2(to.y - from.y, to.x - from.x)}rad`;
	return glow;
}

class SlicedElement {
	private pieces: HTMLElement[] = [];
	private timer = 0;
	private entry: Point | undefined;

	constructor(
		private readonly element: HTMLElement,
		private readonly hand: Cut['hand']
	) {}

	enter(event: PointerEvent): void {
		if (event.pointerType !== 'mouse') return;
		this.entry = { x: event.clientX, y: event.clientY };
		this.cut(this.entry, directionOf(event));
	}

	leave(event: PointerEvent): void {
		const { entry } = this;
		this.entry = undefined;
		const isDragged = (event.buttons & 1) === 1;
		if (isDragged && entry !== undefined && this.isCrossed(entry, event)) {
			this.element.click();
			return;
		}
		this.heal();
	}

	/** A press inside is an ordinary click, which can still be taken back by leaving. */
	press(): void {
		this.entry = undefined;
	}

	/** Also cuts what was pressed by touch or keyboard, which no pointer entered. */
	use(): void {
		if (this.pieces.length === 0) {
			const { left, top, width, height } = this.element.getBoundingClientRect();
			this.cut({ x: left + width / 2, y: top + height / 2 }, { x: 0, y: 0 });
		}
		// Without a blade there are no halves to fly, and the face has to stay
		if (this.pieces.length === 0) return;
		this.element.dataset.cut = 'flying';
		clearTimeout(this.timer);
		this.timer = window.setTimeout(() => this.heal(), flightMilliseconds);
	}

	remove(): void {
		clearTimeout(this.timer);
		this.clear();
	}

	private isCrossed(entry: Point, event: PointerEvent): boolean {
		const { width, height } = this.element.getBoundingClientRect();
		const crossed = Math.hypot(event.clientX - entry.x, event.clientY - entry.y);
		return crossed > Math.min(width, height) * sliceShare;
	}

	private cut(at: Point, direction: Point): void {
		const face = this.element.querySelector<HTMLElement>('[data-face]');
		if (!isBladeDrawn() || face === null) return;
		this.remove();
		const box = this.element.getBoundingClientRect();
		// Panels that lean show the element smaller or larger than it is laid out
		const scale = { x: box.width / face.offsetWidth, y: box.height / face.offsetHeight };
		const entry = { x: (at.x - box.left) / scale.x, y: (at.y - box.top) / scale.y };
		const size = { width: face.offsetWidth, height: face.offsetHeight };
		const cut = cutRectangle(size, entry, direction);
		const inWindow = ({ x, y }: Point) => ({
			x: box.left + x * scale.x,
			y: box.top + y * scale.y
		});
		announceCut({ from: inWindow(cut.from), to: inWindow(cut.to), hand: this.hand });
		this.pieces = [createHalf(face, cut, 0), createHalf(face, cut, 1), createGlow(cut)];
		this.element.append(...this.pieces);
		this.element.dataset.cut = 'closed';
		this.timer = window.setTimeout(
			() => (this.element.dataset.cut = 'open'),
			bladeDelayMilliseconds
		);
	}

	private heal(): void {
		clearTimeout(this.timer);
		if (this.pieces.length === 0) return;
		this.element.dataset.cut = 'closed';
		this.timer = window.setTimeout(() => this.clear(), healMilliseconds);
	}

	private clear(): void {
		this.pieces.forEach((piece) => piece.remove());
		this.pieces = [];
		delete this.element.dataset.cut;
	}
}

/** An attachment: `<a {@attach sliceable('right')}>`. The hand sets the katana's colour. */
export function sliceable(hand: Cut['hand']) {
	return (element: HTMLElement) => {
		const sliced = new SlicedElement(element, hand);
		const listening = new AbortController();
		const { signal } = listening;
		element.addEventListener('pointerenter', (event) => sliced.enter(event), { signal });
		element.addEventListener('pointerleave', (event) => sliced.leave(event), { signal });
		element.addEventListener('pointerdown', () => sliced.press(), { signal });
		element.addEventListener('click', () => sliced.use(), { signal });
		// The browser would drag the link itself along
		element.addEventListener('dragstart', (event) => event.preventDefault(), { signal });
		return () => {
			listening.abort();
			sliced.remove();
		};
	};
}
