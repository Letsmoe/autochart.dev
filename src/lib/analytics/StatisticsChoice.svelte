<!-- @component Lets a visitor stay out of the usage statistics. The choice is kept in the browser. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { hasDeclined, setDeclined } from './analytics';

	let isCounted = $state(true);

	onMount(() => {
		isCounted = !hasDeclined();
	});
</script>

<label class="flex items-center gap-2 font-semibold">
	<input type="checkbox" bind:checked={isCounted} onchange={() => setDeclined(!isCounted)} />
	Count my visits in this browser
</label>
