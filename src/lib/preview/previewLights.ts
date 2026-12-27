/** Which lights a stage is shown in: the level's own, or still ones without events or for calm viewing. */
import type { PreviewContent } from './content';
import { IdleLights } from './lights/idleLights';
import { LampShow } from './lights/lampShow';
import { LevelLights } from './lights/levelLights';
import { LightShow } from './lights/lightShow';
import type { StageLights } from './lights/stageLights';
import type { Swing } from './saberMotion';
import { stageInfo } from './stages/catalog';
import { countUntil, hands, tempoOf, type Hand } from './timeline';

function hasEvents({ beatmap }: PreviewContent): boolean {
	return (
		beatmap.basicEvents.length > 0 ||
		beatmap.colorGroups.length > 0 ||
		beatmap.rotationGroups.length > 0 ||
		beatmap.translationGroups.length > 0
	);
}

export class PreviewLights {
	private content: PreviewContent | null = null;
	private level: LevelLights | null = null;
	private idle: IdleLights | null = null;
	private lamps = new LampShow(new Map());
	private lampStage = '';

	at(
		content: PreviewContent,
		calm: boolean,
		cuts: Record<Hand, Swing[]>,
		seconds: number
	): StageLights {
		if (content !== this.content) {
			this.prepare(content, calm);
		}
		if (this.level !== null) {
			this.level.seconds = seconds;
			return this.level;
		}
		const idle = this.idle as IdleLights;
		idle.seconds = seconds;
		for (const hand of hands) {
			const latest = cuts[hand][countUntil(cuts[hand], seconds, (cut) => cut.seconds) - 1];
			idle.latestCut[hand] = -Infinity;
			if (latest !== undefined) {
				idle.latestCut[hand] = latest.seconds;
			}
		}
		return idle;
	}

	private prepare(content: PreviewContent, calm: boolean): void {
		this.content = content;
		this.level = null;
		this.idle = null;
		if (calm || !hasEvents(content)) {
			this.idle = new IdleLights(content.colors, calm);
			return;
		}
		const { beatmap, colors, environmentName } = content;
		const tempo = tempoOf(content.beatsPerMinute, beatmap.bpmEvents);
		if (environmentName !== this.lampStage) {
			this.lampStage = environmentName;
			const counts = stageInfo(environmentName).groups.map(
				(group) => [group.id, group.lamps] as const
			);
			this.lamps = new LampShow(new Map(counts));
		}
		this.lamps.update(beatmap);
		const show = new LightShow(beatmap.basicEvents, beatmap.boostEvents, tempo, colors);
		this.level = new LevelLights(show, this.lamps, tempo);
	}
}
