/** What the steps of the tours wait for. */
import { copiesOnOneSide } from '#lib/elements/model.ts';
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

/** Also counts what was moved, turned or taken away. */
export function changedObjects(start: Snapshot): Watch {
	const placed = placedSomething(start);
	return (now) => placed(now) || now.objects.length !== start.objects.length;
}

export function joinedNotes(start: Snapshot): Watch {
	return (now) => now.joinedCount > start.joinedCount;
}

export function changedSelection(start: Snapshot): Watch {
	return (now) => now.selection !== start.selection;
}

export function changedGrid(start: Snapshot): Watch {
	return (now) => now.snap !== start.snap;
}

export function markedSpan(start: Snapshot): Watch {
	return (now) => now.span !== undefined && now.span !== start.span;
}

export function startedRepeating(): Watch {
	return (now) => now.isLooping;
}

export function changedSpeed(start: Snapshot): Watch {
	return (now) => now.speedChangeCount > start.speedChangeCount;
}

export function openedRotating(): Watch {
	return (now) => now.isRotating;
}

export function turnedLane(start: Snapshot): Watch {
	return (now) => now.laneRotation !== start.laneRotation;
}

export function turnedExtensionsOn(): Watch {
	return (now) => now.isExtended;
}

export function tiedSides(start: Snapshot): Watch {
	return (now) => now.hasTiedSides !== start.hasTiedSides;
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

export function changedLights(start: Snapshot): Watch {
	return (now) => now.lightCount !== start.lightCount;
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

export function choseElement(): Watch {
	return (now) => now.chosenElementCount > 0;
}

export function mirroredElement(): Watch {
	return ({ show }) =>
		show.elements.some(({ mirror }) => mirror !== undefined && mirror !== 'none');
}

export function repeatedElement(): Watch {
	return ({ show }) => show.elements.some((element) => copiesOnOneSide(element) > 1);
}

export function movingElement(): Watch {
	return ({ show }) =>
		show.elements.some(({ motion }) => motion !== undefined && motion.type !== 'still');
}

export function delayedCue(): Watch {
	return ({ show }) =>
		show.elements.some(({ cues = [] }) => cues.some(({ delay = 0 }) => delay !== 0));
}

export function changedStage(start: Snapshot): Watch {
	return (now) => now.stageName !== start.stageName;
}

export function changedColors(start: Snapshot): Watch {
	return (now) => now.colors !== start.colors;
}

export function hidStage(start: Snapshot): Watch {
	return ({ show }) => show.stage.length > start.show.stage.length;
}
