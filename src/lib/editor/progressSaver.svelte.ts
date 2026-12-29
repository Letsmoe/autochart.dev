/** Saves the edited level shortly after every change: in the browser first, then in the account. */
import { showToast } from '#lib/components/ui/index.ts';
import type { Level } from '#lib/level/index.ts';
import { saveDraft } from './draftStore';
import { pushDraft } from './draftSync';
import type { EditorState } from './editorState.svelte';

export type SaveStatus = 'unchanged' | 'saving' | 'browser' | 'account';

const saveDelayMilliseconds = 800;
/** Between two requests to the server, however much is edited. */
const pushIntervalMilliseconds = 8000;

export class ProgressSaver {
	status = $state<SaveStatus>('unchanged');
	private savedLevel: Level | undefined;
	private saveTimer: ReturnType<typeof setTimeout> | undefined;
	private pushTimer: ReturnType<typeof setTimeout> | undefined;
	private pushedAt = 0;
	private isSignedOut = false;
	/** Requests one after the other: each needs the revision the one before it led to. */
	private pushing: Promise<void> = Promise.resolve();

	constructor(private readonly editor: EditorState) {
		if (editor.isKept) this.savedLevel = editor.level;
	}

	/** To be called with every new state of the level. */
	noticeChange(level: Level): void {
		if (level === this.savedLevel || this.editor.sharing !== undefined) return;
		this.status = 'saving';
		clearTimeout(this.saveTimer);
		this.saveTimer = setTimeout(() => {
			this.save().catch(() =>
				showToast('The browser could not keep a copy of your work.', 'error')
			);
		}, saveDelayMilliseconds);
	}

	/** Saves in the browser at once; the account follows. */
	async save(): Promise<void> {
		clearTimeout(this.saveTimer);
		const { level, progressId, publishedId, sharing } = this.editor;
		await saveDraft({ id: progressId, level, publishedId }, sharing === undefined);
		if (sharing !== undefined) return;
		this.savedLevel = level;
		if (this.editor.level !== level) return;
		this.status = 'browser';
		this.schedulePush();
	}

	/** Leaves nothing unsaved behind. */
	async finish(): Promise<void> {
		if (this.editor.sharing !== undefined) {
			await this.editor.sharing.finish();
			return;
		}
		const isSaving = this.status === 'saving';
		if (isSaving) await this.save();
		if (this.pushTimer === undefined) {
			await this.pushing;
			return;
		}
		await this.push();
	}

	/** Everything, also what was not changed yet, so that others can edit it as well. */
	async saveInAccount(): Promise<void> {
		await this.save();
		await this.finish();
		if (this.status !== 'account') {
			throw new Error('The level could not be saved in your account.');
		}
	}

	private schedulePush(): void {
		if (this.isSignedOut || this.pushTimer !== undefined) return;
		const wait = this.pushedAt + pushIntervalMilliseconds - Date.now();
		this.pushTimer = setTimeout(() => void this.push(), Math.max(0, wait));
	}

	private push(): Promise<void> {
		clearTimeout(this.pushTimer);
		this.pushTimer = undefined;
		this.pushedAt = Date.now();
		this.pushing = this.pushing
			.then(() => this.send())
			.catch((failure: unknown) => showToast((failure as Error).message, 'error'));
		return this.pushing;
	}

	private async send(): Promise<void> {
		const sentLevel = this.savedLevel;
		const outcome = await pushDraft(this.editor.progressId, sentLevel?.files);
		if (outcome.kind === 'signedOut') {
			this.isSignedOut = true;
			return;
		}
		if (outcome.kind === 'copied') {
			this.editor.progressId = outcome.id;
			showToast('This level was changed on another device. Your version is now a copy.', 'info');
			await this.send();
			return;
		}
		if (outcome.songMessage) {
			showToast(`${outcome.songMessage} It stays in this browser.`, 'info');
		}
		if (this.editor.level === sentLevel) this.status = 'account';
	}
}
