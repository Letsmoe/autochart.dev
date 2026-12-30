/** Lays the movement of one play over that of another, to see how alike they are. */
import type { Frame, Pose } from '#lib/shared/rankings/recording.ts';
import type { PlayAlignment } from '#lib/shared/rankings/verification.ts';

function mirrored({ position: [x, y, z], rotation: [a, b, c, w] }: Pose): Pose {
	return { position: [-x, y, z], rotation: [a, -b, -c, w] };
}

/** `alignment` says how the watched play lies on the one that `frames` belong to. */
export function framesOver(frames: Frame[], alignment: PlayAlignment): Frame[] {
	const { seconds, isMirrored, shift } = alignment;
	const unshifted = ({ position, rotation }: Pose): Pose => ({
		position: [position[0] - shift[0], position[1] - shift[1], position[2] - shift[2]],
		rotation
	});
	return frames.map((frame) => {
		const [left, right] = [unshifted(frame.sabers[0]), unshifted(frame.sabers[1])];
		const moved = { seconds: frame.seconds + seconds, head: unshifted(frame.head) };
		if (!isMirrored) return { ...moved, sabers: [left, right] };
		return { ...moved, head: mirrored(moved.head), sabers: [mirrored(right), mirrored(left)] };
	});
}
