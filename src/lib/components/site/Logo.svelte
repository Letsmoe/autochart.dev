<!-- @component The AutoChart logo. -->
<script lang="ts">
	import logoUrl from '#lib/assets/logo.svg';

	let { class: extraClass = 'h-10' }: { class?: string } = $props();
</script>

<img src={logoUrl} alt="AutoChart" width="647" height="212" class={['w-auto', extraClass]} />
