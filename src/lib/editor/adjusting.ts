/** Changing the one number that matters most about an object, step by step. */
import type {
	BasicEvent,
	ColorBox,
	EventGroup,
	JumpSpeedEvent,
	LevelObject,
	Wall
} from '#lib/level/index.ts';
import { isLightEvent, lookOfGroup, painted } from './lighting';
import type { ListName } from './operations';

const brightnessStep = 0.1;
const brightnessLimits = [0.1, 1.5];
const highestValue = 20;
const jumpSpeedStep = 0.5;
export const jumpSpeedLimits = [-29, 29];

function within(value: number, [lowest, highest]: number[]): number {
	return Math.min(highest, Math.max(lowest, Math.round(value * 1000) / 1000));
}

function brighter(brightness: number, steps: number): { brightness: number } {
	return { brightness: within(brightness + steps * brightnessStep, brightnessLimits) };
}

/** Walls get longer by lines of the grid, lights brighter, lasers and notes faster. Others stay as they are. */
export function adjusted(
	item: LevelObject,
	name: ListName,
	steps: number,
	snap: number
): LevelObject {
	if (name === 'walls') {
		const wall = item as Wall;
		const duration = Math.max(Math.min(wall.duration, 1 / snap), wall.duration + steps / snap);
		const resized: Wall = { ...wall, duration };
		return resized;
	}
	if (name === 'colorGroups') {
		const look = lookOfGroup(item as EventGroup<ColorBox>);
		if (look === undefined) {
			return item;
		}
		return painted(item, name, brighter(look.brightness, steps));
	}
	if (name === 'jumpSpeedEvents') {
		const event = item as JumpSpeedEvent;
		const change = within(event.change + steps * jumpSpeedStep, jumpSpeedLimits);
		const faster: JumpSpeedEvent = { ...event, change, usePrevious: 0 };
		return faster;
	}
	if (name !== 'basicEvents') {
		return item;
	}
	const event = item as BasicEvent;
	if (isLightEvent(event)) {
		return painted(event, name, brighter(event.floatValue, steps));
	}
	const value = within(event.value + steps, [0, highestValue]);
	const changed: BasicEvent = { ...event, value };
	return changed;
}

export function isAdjustable(name: ListName): boolean {
	return ['walls', 'basicEvents', 'colorGroups', 'jumpSpeedEvents'].includes(name);
}
