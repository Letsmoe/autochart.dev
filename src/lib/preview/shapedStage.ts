/** What a light show makes of the stage itself: of its parts and of its fog. */
import type { ShowPlayer } from '#lib/elements/showPlayer.ts';
import { thinAir } from './lightHazePass';
import type { StageLights } from './lights/stageLights';
import { StageFrames } from './stageFrames';
import type { StageModel } from './stages/stageModel';
import { StageParts } from './stages/stageParts';

export class ShapedStage {
	private readonly frames = new StageFrames();
	readonly object = this.frames.object;
	private stage: StageModel | undefined;
	private player: ShowPlayer | undefined;
	private parts: StageParts | undefined;

	/** Poses the stage by its lights, and then as the show wants it. */
	pose(stage: StageModel, lights: StageLights, player: ShowPlayer): void {
		this.use(stage, player);
		this.parts?.restore();
		stage.pose(lights);
		this.parts?.apply();
	}

	/** `chosen` is undefined where nobody edits: frames are only for mappers. */
	poseAround(player: ShowPlayer, beat: number, chosen: ReadonlySet<string> | undefined): void {
		thinAir(player.stage.value('fogDensity', beat));
		this.object.visible = chosen !== undefined && this.parts !== undefined;
		if (chosen !== undefined && this.parts !== undefined) {
			this.frames.show(this.parts.missing, chosen);
		}
	}

	dispose(): void {
		this.frames.dispose();
	}

	private use(stage: StageModel, player: ShowPlayer): void {
		if (stage === this.stage && player === this.player) {
			return;
		}
		if (stage === this.stage) {
			this.parts?.restore();
		}
		this.stage = stage;
		this.player = player;
		this.parts = new StageParts(stage.object, player.stage.copies);
	}
}
