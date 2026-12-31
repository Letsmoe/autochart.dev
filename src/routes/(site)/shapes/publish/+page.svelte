<!-- @component Publishing a shape for light shows. -->
<script lang="ts">
	import ModelPublisher from '#lib/components/sabers/ModelPublisher.svelte';
	import SaberColorFields from '#lib/components/sabers/SaberColorFields.svelte';
	import ShapeViewer from '#lib/components/sabers/ShapeViewer.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import type { SaberMesh } from '#lib/sabers/model.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const steps = [
		{
			title: 'Build it around the origin',
			text: 'In metres, facing the player along +z, centred on the origin.'
		},
		{
			title: 'Name the materials',
			text: '“ShapeColor” takes the first colour of the show, “ShapeGlow” glows in it, “OtherColor” glows in the second.'
		}
	];
</script>

<PageTitle title="Publish a shape" back="/workshop?type=shape" />

<ModelPublisher kind="shape" {steps} licence={data.shapeLicence}>
	{#snippet preview(mesh: SaberMesh)}
		<ShapeViewer shape={mesh} />
		<SaberColorFields labels={{ left: 'First', right: 'Second' }} />
	{/snippet}
</ModelPublisher>
