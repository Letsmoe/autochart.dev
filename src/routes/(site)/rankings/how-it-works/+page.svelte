<!-- @component How stars, groove and the checks work, with the numbers the server uses. -->
<script lang="ts">
	import { formatPercent } from '#lib/components/rankings/numbers.ts';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { accuracyCurve, groovePerStar, shareOfNextPlay } from '#lib/shared/rankings/groove.ts';
	import {
		chartVerification,
		playVerification,
		rankedChart
	} from '#lib/shared/rankings/rankingRules.ts';

	function playersNeeded(): string {
		if (rankedChart.fewestPlayers === 1) return 'Someone besides the mapper has';
		return `${rankedChart.fewestPlayers} players besides the mapper have`;
	}
</script>

<PageTitle title="How rankings work" back="/rankings" />
<div class="fills grid grid-cols-1">
	<div class="panel reading scroll-box mx-auto flex w-full max-w-3xl flex-col gap-6">
		<section>
			<h2 class="mb-2 text-2xl">Stars</h2>
			<p>
				A model trained on thousands of rated levels works out the stars from the notes. It can be
				off by up to a star, so moderators check the levels that matter most.
			</p>
		</section>
		<section>
			<h2 class="mb-2 text-2xl">Groove</h2>
			<p class="mb-3 rounded-lg bg-night/60 px-4 py-3 font-mono text-sm">
				groove = stars × {groovePerStar} × factor for your accuracy<br />
				total = best play + {shareOfNextPlay} × second + {shareOfNextPlay}² × third + …
			</p>
			<table class="w-full max-w-sm text-sm tabular-nums">
				<thead>
					<tr class="text-left text-muted"><th>Accuracy</th><th>Factor</th></tr>
				</thead>
				<tbody>
					{#each accuracyCurve as [accuracy, factor] (accuracy)}
						<tr class="border-t border-white/8">
							<td class="py-1">{formatPercent(accuracy)}</td>
							<td>{factor.toFixed(2)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
			<p class="mt-3">Below 50 % a play gives nothing.</p>
		</section>
		<section>
			<h2 class="mb-2 text-2xl">Which levels count</h2>
			<ul class="list-disc space-y-1 pl-5">
				<li>Public levels, in their current version.</li>
				<li>
					At least {rankedChart.shortestSeconds} seconds and {rankedChart.fewestNotes} notes long.
				</li>
				<li>
					{playersNeeded()} finished it.
				</li>
				<li>Not your own levels.</li>
				<li>Played to the end, without modifiers or practice mode.</li>
			</ul>
		</section>
		<section>
			<h2 class="mb-2 text-2xl">What people check</h2>
			<p>These give no groove until a moderator has checked them:</p>
			<ul class="mt-2 list-disc space-y-1 pl-5">
				<li>
					Levels with {chartVerification.stars} stars or more, and the
					{chartVerification.mostPlayedCharts} most played ones.
				</li>
				<li>
					The first {playVerification.placesOfChart} places of a level, best plays from
					{playVerification.bestPlayGroove} groove on, and plays that lead into the top
					{playVerification.placesOfSite} of the site.
				</li>
				<li>Unusual plays.</li>
			</ul>
			<p class="mt-2">Until then your earlier play counts.</p>
		</section>
		<section>
			<h2 class="mb-2 text-2xl">Fair play</h2>
			<p>
				Your headset sends a recording of the play, and we work out the score from it again. If a
				play looks wrong anyway, report it.
			</p>
		</section>
	</div>
</div>
