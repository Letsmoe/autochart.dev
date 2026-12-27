<!-- @component Publishing a saber. -->
<script lang="ts">
	import ModelPublisher from '#lib/components/sabers/ModelPublisher.svelte';
	import SaberColorFields from '#lib/components/sabers/SaberColorFields.svelte';
	import SaberViewer from '#lib/components/sabers/SaberViewer.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import type { SaberMesh } from '#lib/sabers/model.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const steps = [
		{
			title: 'Build it upright',
			text: 'In metres, with the hand at the origin and the blade pointing up to about 1 m.'
		},
		{
			title: 'Name the materials',
			text: '“SaberColor” takes the player’s colour, “SaberGlow” shines in it, and “OtherColor” shines in the colour of the other hand. All others keep their own.'
		}
	];
</script>

<PageTitle title="Publish a saber" back="/sabers" />

<ModelPublisher kind="saber" {steps} licence={data.saberLicence}>
	{#snippet preview(mesh: SaberMesh)}
		<SaberViewer saber={mesh} />
		<SaberColorFields />
	{/snippet}
</ModelPublisher>
