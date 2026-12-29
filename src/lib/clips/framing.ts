/** Where the camera of a clip stands: behind the player, moving slowly enough not to be noticed much. */
import type { Staging } from '#lib/preview/scene.ts';
import type { Span } from './span';
import { eased } from './timing';

const fieldOfView = 66;
const eyes = { y: 2.12, z: 2.2 };
/** Little below the eyes, so that the lights above take more of the picture than the floor. */
const target = { y: 1.62, z: -2.4 };
/** Metres to each side, and how long one way there and back takes. */
const sway = { metres: 0.09, seconds: 13 };
/** Metres the camera comes closer over a clip. */
const approach = 0.25;

/** `spanOfNow` is asked before every picture, as the span can be moved. */
export function clipStaging(spanOfNow: () => Span, isCalm: boolean): Staging {
	return {
		pixelRatio: 1,
		fieldOfView,
		aim(camera, seconds) {
			let side = 0;
			let closer = 0;
			if (!isCalm) {
				const span = spanOfNow();
				const elapsed = seconds - span.start;
				side = sway.metres * Math.sin((2 * Math.PI * elapsed) / sway.seconds);
				closer = approach * eased(elapsed, 0, span.length);
			}
			camera.position.set(side, eyes.y, eyes.z - closer);
			camera.lookAt(side * 0.4, target.y, target.z);
		}
	};
}
