<!-- @component A country's flag as a picture, since Windows has no flags among its emojis. -->
<script lang="ts" module>
	const flags = import.meta.glob<string>('/node_modules/country-flag-icons/3x2/*.svg', {
		eager: true,
		query: '?url&no-inline',
		import: 'default'
	});
</script>

<script lang="ts">
	import { countryName } from '#lib/shared/rankings/countries.ts';

	let { country, class: extraClass }: { country: string; class?: string } = $props();

	let name = $derived(countryName(country));
</script>

<img
	src={flags[`/node_modules/country-flag-icons/3x2/${country}.svg`]}
	alt={name}
	title={name}
	width="24"
	height="16"
	class={['inline-block h-4 w-6 shrink-0 rounded-xs object-cover', extraClass]}
/>
