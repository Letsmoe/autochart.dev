/** What becomes of the lights when another stage is chosen: carried over, made anew or left as they are. */
/* eslint-disable svelte/prefer-svelte-reactivity -- the selection is replaced, never changed in place */
import { showToast } from '#lib/components/ui/index.ts';
import { environmentOf, isRotating, type Difficulty, type Level } from '#lib/level/index.ts';
import { songOf } from '#lib/preview/levelChoice.ts';
import { hasLights, sameDifficulty, takeOver } from './difficulties';
import type { EditorState } from './editorState.svelte';
import { generatePart, withGeneratedPart, type GeneratedPart } from './generate';
import { lightsFit, withCarriedLights } from './lightTransfer';
import { withStage } from './stageChoice';
import { GenerationTask } from './task.svelte';

function isOnStage(level: Level, environmentName: string): (difficulty: Difficulty) => boolean {
	return (difficulty) => environmentOf(level.info, difficulty) === environmentName;
}

/** The lights of one difficulty for all in the same stage, so that the level keeps one light show. */
function withLightsOf(level: Level, source: Difficulty): Level {
	const isMeant = isOnStage(level, environmentOf(level.info, source));
	return level.difficulties
		.filter((difficulty) => difficulty !== source && isMeant(difficulty))
		.reduce(
			(next, target) =>
				takeOver(next, target, { source: level, sourceDifficulty: source, part: 'lights' }),
			level
		);
}

export class StageLights extends GenerationTask {
	/** The stage the lights were made for, or empty if that is not known to be another one. */
	private madeFor = $state('');
	/** Whether that is the stage of the difficulties that turn the player, which have their own. */
	private isOfRotating = $state(false);
	/** The level before its lights were changed, to which undoing leads back. */
	private before = $state.raw<{ level: Level; madeFor: string }>();

	constructor(private readonly editor: EditorState) {
		super('stage lights');
	}

	/** The stage the lights still belong to, if they do not fit the current one. */
	get misfit(): string {
		const { level, content, difficulty } = this.editor;
		const { origin } = this;
		if (isRotating(difficulty) !== this.isOfRotating) {
			return '';
		}
		if (origin === '' || lightsFit(origin, content.environmentName)) {
			return '';
		}
		if (!level.difficulties.some(hasLights)) {
			return '';
		}
		return origin;
	}

	private get origin(): string {
		if (this.before !== undefined && this.before.level === this.editor.level) {
			return this.before.madeFor;
		}
		return this.madeFor;
	}

	/** Takes over a level whose lights are for the current stage. */
	private setLit(level: Level): void {
		const { editor } = this;
		this.before = { level: editor.level, madeFor: this.origin };
		this.madeFor = '';
		editor.selection = new Set();
		editor.setLevel(level);
	}

	chooseStage(environmentName: string): void {
		const { level, content, difficulty } = this.editor;
		const isOfSame = isRotating(difficulty) === this.isOfRotating;
		this.madeFor = (isOfSame && this.origin) || content.environmentName;
		this.isOfRotating = isRotating(difficulty);
		this.editor.setLevel(withStage(level, environmentName, difficulty));
	}

	carryOver(): void {
		const { level, content } = this.editor;
		const { environmentName } = content;
		const isMeant = isOnStage(level, environmentName);
		this.setLit(withCarriedLights(level, this.origin, environmentName, isMeant));
	}

	/** Has the generator make lights for the current stage, for all difficulties. */
	async makeNew(): Promise<void> {
		const { level, difficulty, content } = this.editor;
		const { environmentName } = content;
		const generated = await this.run((hooks) =>
			generatePart(level, difficulty, environmentName, { part: 'lights' }, hooks)
		);
		if (generated !== undefined) {
			this.takeIn(generated, level, environmentName);
		}
		if (this.error) {
			showToast(this.error, 'error');
		}
	}

	/** The level may have been edited meanwhile. */
	private takeIn(generated: GeneratedPart, before: Level, environmentName: string): void {
		const { editor } = this;
		const isTarget = (other: Difficulty) => sameDifficulty(other, generated.target);
		const target = editor.level.difficulties.find(isTarget);
		const isSameSong = songOf(editor.level) === songOf(before);
		const isSameStage = editor.content.environmentName === environmentName;
		if (target === undefined || !isSameSong || !isSameStage) {
			this.error =
				'The song, the stage or the difficulty was changed meanwhile, so the lights were not used.';
			return;
		}
		const lit = withGeneratedPart(editor.level, target, generated);
		this.setLit(withLightsOf(lit, lit.difficulties.find(isTarget) as Difficulty));
	}
}
