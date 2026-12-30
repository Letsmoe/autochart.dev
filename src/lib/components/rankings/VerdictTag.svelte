<!-- @component How much a number or a play stands out, as a symbol with a word. -->
<script lang="ts">
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import EyeIcon from 'phosphor-svelte/lib/EyeIcon';
	import WarningIcon from 'phosphor-svelte/lib/WarningIcon';

	interface Props {
		tone: 'good' | 'look' | 'bad';
		text: string;
		class?: string;
	}

	let { tone, text, class: extraClass }: Props = $props();

	const looks = {
		good: { icon: CheckIcon, colors: 'bg-success/15 text-success' },
		look: { icon: EyeIcon, colors: 'bg-warning/15 text-warning' },
		bad: { icon: WarningIcon, colors: 'bg-hand-left/20 text-hand-left' }
	};
	let look = $derived(looks[tone]);
</script>

<span
	class={[
		'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-semibold',
		look.colors,
		extraClass
	]}
>
	<look.icon weight="bold" class="size-3.5" aria-hidden="true" />
	{text}
</span>
