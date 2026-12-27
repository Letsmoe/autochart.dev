<!-- @component Song details, cover, preview start, beat grid and sections. -->
<script lang="ts">
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import { Button, Field, showToast } from '#lib/components/ui/index.ts';
	import type { LevelInfo } from '#lib/level/index.ts';
	import type { EditorState } from '../editorState.svelte';
	import { coverFile, sectionsOfSound, type Section } from '../media';
	import { sectionsOf, withSections } from '../sections';

	interface Props {
		editor: EditorState;
		peaks: Float32Array | undefined;
	}

	let { editor, peaks }: Props = $props();

	type TextField = 'songName' | 'songSubName' | 'songAuthorName' | 'levelAuthorName';

	const texts: [TextField, string][] = [
		['songName', 'Song name'],
		['songSubName', 'Subtitle'],
		['songAuthorName', 'Artist'],
		['levelAuthorName', 'Mapper']
	];

	let coverAddress = $state('');
	let sections = $derived(sectionsOf(editor.level));
	let cover = $derived(editor.level.files.get(editor.level.info.coverFileName));

	$effect(() => {
		if (cover === undefined) {
			coverAddress = '';
			return;
		}
		const address = URL.createObjectURL(new Blob([cover as BlobPart]));
		coverAddress = address;
		return () => URL.revokeObjectURL(address);
	});

	function setInfo(change: Partial<LevelInfo>, joinKey: string): void {
		editor.setLevel({ ...editor.level, info: { ...editor.level.info, ...change } }, joinKey);
	}

	function textOf(event: Event): string {
		return (event.currentTarget as HTMLInputElement).value;
	}

	async function chooseCover(event: Event): Promise<void> {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (file === undefined) {
			return;
		}
		try {
			const { name, bytes } = await coverFile(file);
			const replaced = [editor.level.info.coverFileName, name];
			const kept = [...editor.level.files].filter(([other]) => !replaced.includes(other));
			const files = new Map([...kept, [name, bytes]]);
			const info = { ...editor.level.info, coverFileName: name };
			editor.setLevel({ ...editor.level, info, files });
		} catch {
			showToast('This picture could not be read.', 'error');
		}
	}

	function setGrid(beatsPerMinute: number, firstBeatSeconds: number): void {
		if (beatsPerMinute >= 30 && beatsPerMinute <= 500 && firstBeatSeconds >= 0) {
			editor.setGrid({ beatsPerMinute, firstBeatSeconds });
		}
	}

	function setSections(next: Section[]): void {
		editor.setLevel(withSections(editor.level, next));
	}

	function addSection(): void {
		const added = { seconds: editor.playback.seconds, name: `Part ${sections.length + 1}` };
		setSections([...sections, added].sort((first, second) => first.seconds - second.seconds));
	}

	function markSection(index: number): void {
		const next = sections[index + 1];
		let endSeconds = editor.playback.durationSeconds;
		if (next !== undefined) {
			endSeconds = next.seconds;
		}
		editor.playback.seek(sections[index].seconds);
		editor.span = { firstSeconds: sections[index].seconds, endSeconds };
	}
</script>

<div class="flex flex-col gap-3">
	{#each texts as [key, label] (key)}
		<Field
			{label}
			maxlength={100}
			value={editor.level.info[key]}
			onchange={(event: Event) => setInfo({ [key]: textOf(event) }, key)}
		/>
	{/each}
	<div class="flex items-end gap-3">
		{#if coverAddress}
			<img src={coverAddress} alt="Cover of the level" class="size-20 rounded-lg object-cover" />
		{/if}
		<Field label="Cover" type="file" accept="image/*" onchange={chooseCover} />
	</div>
	<div class="grid grid-cols-2 gap-2">
		<Field
			label="Tempo (BPM)"
			type="number"
			step="0.01"
			value={editor.grid.beatsPerMinute}
			onchange={(event: Event) => setGrid(Number(textOf(event)), editor.grid.firstBeatSeconds)}
		/>
		<Field
			label="First beat (s)"
			type="number"
			step="0.005"
			min="0"
			value={editor.grid.firstBeatSeconds}
			onchange={(event: Event) => setGrid(editor.grid.beatsPerMinute, Number(textOf(event)))}
		/>
	</div>
	<p class="text-sm text-muted">
		The grid only: everything keeps its moment in the song.
		{#if editor.difficulty.beatmap.bpmEvents.length > 2}
			This level changes its tempo; setting a grid here replaces those changes.
		{/if}
	</p>
	<div class="grid grid-cols-2 gap-2">
		<Field
			label="Preview starts (s)"
			type="number"
			step="0.1"
			min="0"
			value={Math.round(editor.level.info.previewStartTime * 10) / 10}
			onchange={(event: Event) =>
				setInfo({ previewStartTime: Number(textOf(event)) }, 'previewStart')}
		/>
		<Button
			size="small"
			variant="secondary"
			class="self-end"
			onclick={() => setInfo({ previewStartTime: editor.playback.seconds }, 'previewStart')}
		>
			Use cursor
		</Button>
	</div>
	<div class="border-t border-line pt-3">
		<h3 class="mb-2 text-sm font-semibold">Sections</h3>
		<ul class="flex flex-col gap-1">
			{#each sections as section, index (index)}
				<li class="flex items-center gap-1">
					<input
						class="control"
						aria-label="Name of section {index + 1}"
						value={section.name}
						onchange={(event) =>
							setSections(sections.with(index, { ...section, name: textOf(event) }))}
					/>
					<Button size="small" variant="ghost" onclick={() => markSection(index)}>Mark</Button>
					<Button
						size="small"
						variant="ghost"
						aria-label="Remove section {index + 1}"
						onclick={() => setSections(sections.toSpliced(index, 1))}
					>
						<XIcon weight="bold" class="size-4" aria-hidden="true" />
					</Button>
				</li>
			{/each}
		</ul>
		<div class="mt-2 flex flex-wrap gap-1">
			<Button size="small" variant="secondary" onclick={addSection}>Add at cursor</Button>
			{#if peaks}
				<Button
					size="small"
					variant="secondary"
					onclick={() => setSections(sectionsOfSound(peaks))}
				>
					Find from the sound
				</Button>
			{/if}
		</div>
	</div>
</div>
