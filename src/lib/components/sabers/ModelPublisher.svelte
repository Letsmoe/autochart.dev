<!-- @component Publishing a saber or shape: a .glb file, checked and shown here before anything is sent. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import UploadSimpleIcon from 'phosphor-svelte/lib/UploadSimpleIcon';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Notice from '#lib/components/site/Notice.svelte';
	import ScriptForm from '#lib/components/site/ScriptForm.svelte';
	import Statement from '#lib/components/site/Statement.svelte';
	import StepList from '#lib/components/site/StepList.svelte';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import { publishModel } from '#lib/publishing/publishModel.ts';
	import { SaberError, saberLimits, type SaberMesh } from '#lib/sabers/model.ts';
	import type { UploadLicence } from '#lib/shared/saberLicence.ts';
	import type { ModelKind } from '#lib/shared/sabers.ts';
	import SaberDetailFields from './SaberDetailFields.svelte';

	interface Props {
		kind: ModelKind;
		/** How to make one. */
		steps: { title: string; text: string }[];
		licence: UploadLicence;
		/** Shows the chosen model. */
		preview: Snippet<[SaberMesh]>;
	}

	let { kind, steps, licence, preview }: Props = $props();

	const names: Record<ModelKind, string> = { saber: 'Saber', shape: 'Shape' };
	const exportStep = {
		title: 'Export it as .glb',
		text: `With everything in one file: up to ${saberLimits.uploadBytes / 1_000_000} MB, ${saberLimits.triangles.toLocaleString('en')} triangles and ${saberLimits.textures} PNG textures.`
	};

	let picker = $state.raw<HTMLInputElement>();
	let file = $state.raw<File>();
	let mesh = $state.raw<SaberMesh>();
	let message = $state('');
	let chooseLabel = $derived.by(() => {
		if (mesh === undefined) return `Choose a ${kind}`;
		return 'Choose another';
	});

	async function take(chosen: File): Promise<void> {
		if (chosen.size > saberLimits.uploadBytes) {
			throw new SaberError(`A ${kind} may have up to ${saberLimits.uploadBytes / 1_000_000} MB.`);
		}
		const { readGlb } = await import('#lib/sabers/glb/readGlb.ts');
		mesh = readGlb(new Uint8Array(await chosen.arrayBuffer()), kind);
		file = chosen;
		message = '';
	}

	async function takeFile(event: Event): Promise<void> {
		const input = event.currentTarget as HTMLInputElement;
		const chosen = input.files?.[0];
		if (chosen === undefined) return;
		try {
			await take(chosen);
		} catch (failure) {
			mesh = undefined;
			file = undefined;
			message = 'This file could not be read.';
			if (failure instanceof SaberError) message = failure.message;
		}
		// So that the same file can be chosen again after a change
		input.value = '';
	}

	async function publish(form: FormData) {
		if (file === undefined) return { error: 'Choose a .glb file first.' };
		const outcome = await publishModel(kind, file, form);
		if ('message' in outcome) return { error: outcome.message };
		await goto(resolve(`${kind}s/${outcome.id}`));
	}
</script>

<div
	class="room fills grid items-start gap-6 [--eye-height:45%] lg:grid-cols-[14rem_minmax(0,1.2fr)_minmax(0,1fr)] fit:pb-6"
>
	<div class="lean-left flex min-w-0 flex-col gap-5 [--lean:9deg]">
		{#if message}
			<Notice kind="error">{message}</Notice>
		{/if}
		<input
			bind:this={picker}
			type="file"
			class="hidden"
			accept=".glb"
			aria-label="{names[kind]} file"
			onchange={takeFile}
		/>
		<MenuTile
			label={chooseLabel}
			color="red"
			small
			icon={UploadSimpleIcon}
			onclick={() => picker?.click()}
		/>
	</div>

	<div class="panel scroll-box min-w-0 max-lg:order-2">
		<ScriptForm submitLabel="Publish" submit={publish}>
			<h2 class="text-2xl">Details</h2>
			<SaberDetailFields />
			<Statement name="madeOrHoldsRights" text={licence.rights} />
			<Statement name="licence" text={licence.licence} />
			<input type="hidden" name="licenceVersion" value={licence.version} />
			<p class="text-sm text-muted">
				Please don’t copy brands, characters or other people’s models.
				<a href={resolve('legal/copyright')} class="text-link">Copyright rules</a>
			</p>
		</ScriptForm>
	</div>

	<div class="lean-right scroll-box flex min-w-0 flex-col gap-5 [--lean:9deg] max-lg:order-1">
		<section class="panel flex flex-col gap-3 p-3!" aria-label="Preview of the {kind}">
			{#if mesh !== undefined}
				{@render preview(mesh)}
			{:else}
				<p class="grid aspect-video place-items-center rounded-xl bg-night text-muted">
					Your {kind} shows up here.
				</p>
			{/if}
		</section>
		<section class="panel" aria-labelledby="steps-heading">
			<h2 id="steps-heading" class="mb-3 text-2xl">How to make one</h2>
			<StepList steps={[...steps, exportStep]} />
		</section>
	</div>
</div>
