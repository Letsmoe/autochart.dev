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
			text: 'In metres and facing the player along +z. It turns and grows around the origin, and mappers choose its size.'
		},
		{
			title: 'Name the materials',
			text: '“ShapeGlow” shines in the first colour of the light show, “OtherColor” in the second, and “ShapeColor” is painted in the first. All others keep their own.'
		}
	];
</script>

<PageTitle title="Publish a shape" back="/shapes" />

<ModelPublisher kind="shape" {steps} licence={data.shapeLicence}>
	{#snippet preview(mesh: SaberMesh)}
		<ShapeViewer shape={mesh} />
		<SaberColorFields labels={{ left: 'First', right: 'Second' }} />
	{/snippet}
</ModelPublisher>
