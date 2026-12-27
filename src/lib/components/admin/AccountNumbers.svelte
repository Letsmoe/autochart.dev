<!-- @component One account in numbers: its levels, its plays and what it stores. -->
<script lang="ts">
	import { formatGroove } from '#lib/components/rankings/numbers.ts';
	import { formatAge } from '#lib/components/site/formatting.ts';
	import type { AccountStatistics } from '#lib/shared/activity.ts';
	import NumberList from './NumberList.svelte';

	let { statistics }: { statistics: AccountStatistics } = $props();

	function megabytes(bytes: number): string {
		return `${(bytes / 1_000_000).toFixed(1)} MB`;
	}

	function ageOf(moment: string | undefined): string {
		if (moment === undefined) return 'Never';
		return formatAge(moment);
	}

	function rankingState({ ranking, isExcluded }: AccountStatistics): string {
		if (isExcluded) return 'Excluded';
		if (!ranking) return 'Has not agreed';
		return `${formatGroove(ranking.groove)} Groove`;
	}

	let levelNumbers = $derived([
		{ name: 'Levels', value: statistics.levels.total },
		{ name: 'Of those public', value: statistics.levels.public },
		{ name: 'Unfinished', value: statistics.levels.unfinished },
		{ name: 'Downloads', value: statistics.levels.downloads },
		{ name: 'Thumbs up', value: statistics.levels.thumbsUp },
		{ name: 'Thumbs down', value: statistics.levels.thumbsDown }
	]);
	let playerNumbers = $derived([
		{ name: 'Leaderboards', value: rankingState(statistics) },
		{ name: 'Plays', value: statistics.plays.total },
		{ name: 'Of those unusual', value: statistics.plays.flagged },
		{ name: 'Last play', value: ageOf(statistics.plays.lastAt) },
		{ name: 'Headsets', value: statistics.headsets.count },
		{ name: 'Headset last seen', value: ageOf(statistics.headsets.lastSeenAt) }
	]);
	let otherNumbers = $derived([
		{ name: 'Ratings given', value: statistics.given.ratings },
		{ name: 'Comments written', value: statistics.given.comments },
		{ name: 'Published levels', value: megabytes(statistics.storedBytes.levels) },
		{ name: 'Unfinished levels', value: megabytes(statistics.storedBytes.unfinished) },
		{ name: 'Headset songs', value: megabytes(statistics.storedBytes.headsetSongs) },
		{ name: 'Recorded plays', value: megabytes(statistics.storedBytes.recordings) }
	]);
</script>

<div class="mt-5 grid items-start gap-5 lg:grid-cols-3">
	<NumberList title="Making" numbers={levelNumbers} />
	<NumberList title="Playing" numbers={playerNumbers} />
	<NumberList title="Feedback and storage" numbers={otherNumbers} />
</div>
