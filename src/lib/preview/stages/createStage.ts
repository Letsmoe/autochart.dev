/** The model that draws an environment. */
import { StageBuilder } from './builder';
import { stageInfo } from './catalog';
import { groupStage } from './groupStage';
import { measuredStage } from './measuredStage';
import { isMeasured, loadStageTable } from './measuredTable';
import { platform } from './parts';
import type { StageModel } from './stageModel';

/** Nothing but the player's platform. */
export function createDarkStage(): StageModel {
	const builder = new StageBuilder();
	platform(builder);
	return builder.build();
}

export async function createStage(environmentName: string): Promise<StageModel> {
	if (isMeasured(environmentName)) {
		return measuredStage(await loadStageTable(environmentName));
	}
	const builder = new StageBuilder();
	groupStage(stageInfo(environmentName))(builder);
	return builder.build();
}
