/** The visitor's own stages, and the requests of the editor about stages. */
import { SvelteURLSearchParams } from 'svelte/reactivity';
import { send } from '#lib/components/site/siteRequest.ts';
import { showToast } from '#lib/components/ui/index.ts';
import type { StagePage, StageSummary } from '#lib/shared/stages.ts';
import { readStage, writtenStage, type StageContent } from './stageContent';
import { renderStagePicture } from './stagePicture';

const path = '/api/stages';

export interface NewStage {
	name: string;
	isPublic: boolean;
	content: StageContent;
}

async function formOf({ name, isPublic, content }: NewStage): Promise<FormData> {
	const form = new FormData();
	form.set('name', name);
	form.set('isPublic', String(isPublic));
	form.set('content', writtenStage(content));
	form.set('picture', await renderStagePicture(content), 'stage.png');
	return form;
}

async function upload(stage: NewStage): Promise<StageSummary | undefined> {
	const response = await fetch(path, { method: 'POST', body: await formOf(stage) });
	const answer = (await response.json()) as { stage?: StageSummary; message?: string };
	if (answer.stage === undefined) {
		showToast(answer.message || 'The stage could not be saved.', 'error');
	}
	return answer.stage;
}

/** Nothing if it could not be loaded, after telling so. */
export async function loadStageContent(id: string): Promise<StageContent | undefined> {
	try {
		const response = await fetch(`${path}/${id}`);
		if (!response.ok) throw new Error(`The stage answered with ${response.status}.`);
		const { content } = (await response.json()) as { content: string };
		return readStage(content);
	} catch {
		showToast('The stage could not be loaded.', 'error');
		return undefined;
	}
}

export async function searchSharedStages(
	query: string,
	page: number
): Promise<StagePage | undefined> {
	const parameters = new SvelteURLSearchParams({ query, page: String(page) });
	try {
		const response = await fetch(`${path}/shared?${parameters}`);
		if (!response.ok) throw new Error(`The search answered with ${response.status}.`);
		return (await response.json()) as StagePage;
	} catch {
		showToast('The stages could not be loaded.', 'error');
		return undefined;
	}
}

export class StageStore {
	stages = $state.raw<StageSummary[]>([]);
	signedIn = $state(false);

	async load(): Promise<void> {
		try {
			const response = await fetch(path);
			if (!response.ok) throw new Error(`The stages answered with ${response.status}.`);
			const answer = (await response.json()) as { signedIn: boolean; stages: StageSummary[] };
			this.signedIn = answer.signedIn;
			this.stages = answer.stages;
		} catch {
			showToast('Your stages could not be loaded.', 'error');
		}
	}

	/** Whether it was saved. */
	async save(stage: NewStage): Promise<boolean> {
		let saved: StageSummary | undefined;
		try {
			saved = await upload(stage);
		} catch (failure) {
			console.error('The stage could not be saved', failure);
			showToast('The stage could not be saved.', 'error');
		}
		if (saved === undefined) return false;
		this.stages = [saved, ...this.stages];
		return true;
	}

	async change(stage: StageSummary, name: string, isPublic: boolean): Promise<boolean> {
		const response = await send('PUT', `${path}/${stage.id}`, { name, isPublic });
		if (!response) return false;
		const { stage: changed } = (await response.json()) as { stage: StageSummary };
		this.stages = this.stages.map((other) => {
			if (other.id === stage.id) return changed;
			return other;
		});
		return true;
	}

	async remove(stage: StageSummary): Promise<boolean> {
		if (!(await send('DELETE', `${path}/${stage.id}`))) return false;
		this.stages = this.stages.filter((other) => other.id !== stage.id);
		return true;
	}
}
