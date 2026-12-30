<!-- @component Where the mod is downloaded, and how it gets into the game on Quest and PC. -->
<script lang="ts">
	import DesktopTowerIcon from 'phosphor-svelte/lib/DesktopTowerIcon';
	import DownloadSimpleIcon from 'phosphor-svelte/lib/DownloadSimpleIcon';
	import VirtualRealityIcon from 'phosphor-svelte/lib/VirtualRealityIcon';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import StepList from '#lib/components/site/StepList.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import { modDownloads, releaseNotesAddress } from '#lib/shared/modAddress.ts';

	const versions = [
		{
			name: 'Quest',
			game: 'Beat Saber 1.45.3',
			icon: VirtualRealityIcon,
			download: modDownloads.quest,
			tool: { name: 'Open ModsBeforeFriday', address: 'https://mbf.bsquest.xyz' },
			steps: [
				{ title: 'Mod the game', text: 'Connect your Quest and open ModsBeforeFriday.' },
				{ title: 'Add AutoChart', text: 'Drop the downloaded file in there.' },
				{ title: 'Play', text: 'Choose AutoChart in the main menu.' }
			]
		},
		{
			name: 'PC',
			game: 'Beat Saber 1.47.0 on Steam',
			icon: DesktopTowerIcon,
			download: modDownloads.pc,
			tool: { name: 'Get BSManager', address: 'https://www.bsmanager.io' },
			steps: [
				{ title: 'Start the game once', text: 'Without mods. Then close it again.' },
				{
					title: 'Mod the game',
					text: 'In BSManager, install BSIPA, SongCore, BeatSaberMarkupLanguage and SiraUtil.'
				},
				{ title: 'Add AutoChart', text: 'Unpack the downloaded file into the game’s folder.' },
				{ title: 'Play', text: 'Choose AutoChart in the main menu.' }
			]
		}
	];
</script>

<svelte:head>
	<meta
		name="description"
		content="Turn your own songs into Beat Saber levels right in the game, on Quest and on PC."
	/>
</svelte:head>

<PageTitle title="Get the mod" />

<div class="room fills flex flex-col gap-4 [--eye-height:40%] fit:pb-6">
	<div class="grid w-full grid-cols-1 items-stretch gap-5 md:grid-cols-2">
		{#each versions as { name, game, icon: Icon, download, tool, steps } (name)}
			<section class="panel flex flex-col gap-5" aria-label="AutoChart for {name}">
				<div class="flex items-center gap-4">
					<Icon weight="bold" class="size-10 shrink-0 text-hand-right" aria-hidden="true" />
					<div>
						<h2 class="text-3xl">{name}</h2>
						<p class="text-sm text-muted">{game}</p>
					</div>
				</div>
				<StepList {steps} />
				<div class="mt-auto flex flex-wrap items-center gap-3">
					<Button href={download} rel="external">
						<DownloadSimpleIcon weight="bold" class="size-5" aria-hidden="true" />
						Download
					</Button>
					<Button href={tool.address} variant="secondary" rel="external">{tool.name}</Button>
				</div>
			</section>
		{/each}
	</div>
	<Button href={releaseNotesAddress} variant="secondary" rel="external" class="self-center">
		What’s new
	</Button>
</div>
