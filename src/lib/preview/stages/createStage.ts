/** The model that draws an environment: a registered one, else the site's own. */
import { StageBuilder } from './builder';
import { stageInfo } from './catalog';
import { groupStage } from './groupStage';
import { measuredStage } from './measuredStage';
import { isMeasured, loadStageTable } from './measuredTable';
import { platform } from './parts';
import { registeredStageModel, type StageModel } from './stageModel';

async function createOwnStage(environmentName: string): Promise<StageModel> {
	if (isMeasured(environmentName)) {
		return measuredStage(await loadStageTable(environmentName));
	}
	const builder = new StageBuilder();
	groupStage(stageInfo(environmentName))(builder);
	return builder.build();
}

/** Nothing but the player's platform. */
export function createDarkStage(): StageModel {
	const builder = new StageBuilder();
	platform(builder);
	return builder.build();
}

export async function createStage(environmentName: string): Promise<StageModel> {
	const registered = registeredStageModel(environmentName);
	if (registered === undefined) {
		return createOwnStage(environmentName);
	}
	return registered(stageInfo(environmentName));
}
