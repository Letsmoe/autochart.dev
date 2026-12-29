<!-- @component A required checkbox for a statement of a notice or counter-notice. Sends `yes`. -->
<script lang="ts">
	import { Checkbox } from '#lib/components/ui/index.ts';

	let { name, text }: { name: string; text: string } = $props();
</script>

<label class="flex items-start gap-3 text-sm">
	<Checkbox {name} value="yes" required />
	<span>{text}</span>
</label>
