/** What the steps of the tours wait for. */
import type { Snapshot, Watch } from './steps';

export function playedAndPaused(): Watch {
	let played = false;
	return (now) => {
		played = played || now.playing;
		return played && !now.playing;
	};
}

export function movedWhilePaused(start: Snapshot): Watch {
	return (now) => !now.playing && Math.abs(now.seconds - start.seconds) > 0.05;
}

export function choseAnotherTool(start: Snapshot): Watch {
	return (now) => now.tool !== start.tool || now.direction !== start.direction;
}

export function placedSomething(start: Snapshot): Watch {
	const before = new Set(start.objects);
	return (now) => now.objects.some((object) => !before.has(object));
}

export function selectedSeveral(start: Snapshot): Watch {
	return (now) => now.selection !== start.selection && now.selection.size > 1;
}

export function switchedMode(start: Snapshot): Watch {
	return (now) => now.mode !== start.mode;
}

export function openedBothTabs(): Watch {
	const opened = new Set<string>();
	return (now) => {
		opened.add(now.tab);
		return opened.has('difficulty') && opened.has('stage');
	};
}

export function closedHotkeys(): Watch {
	let opened = false;
	return (now) => {
		opened = opened || now.helping;
		return opened && !now.helping;
	};
}

/** Long enough on names of lights to have seen two of them shine. */
export function pointedAtTwoLights(): Watch {
	const seen = new Set<string>();
	return (now) => {
		if (now.hoveredLight !== undefined) {
			seen.add(now.hoveredLight);
		}
		return seen.size > 1;
	};
}

export function choseAnotherBrush(start: Snapshot): Watch {
	return (now) => now.brush !== start.brush;
}

export function placedLight(start: Snapshot): Watch {
	return (now) => now.lightCount > start.lightCount;
}

export function markedSpan(start: Snapshot): Watch {
	return (now) => now.span !== undefined && now.span !== start.span;
}

export function addedElement(start: Snapshot): Watch {
	return (now) => now.elementCount > start.elementCount;
}

export function changedShow(start: Snapshot): Watch {
	return (now) => now.show !== start.show;
}

export function setCue(start: Snapshot): Watch {
	return (now) => now.cueCount > start.cueCount;
}
