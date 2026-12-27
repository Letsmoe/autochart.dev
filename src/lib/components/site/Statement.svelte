<!-- @component A required checkbox for a statement of a notice or counter-notice. Sends `yes`. -->
<script lang="ts">
	let { name, text }: { name: string; text: string } = $props();
</script>

<label class="flex items-start gap-3 text-sm">
	<input type="checkbox" {name} value="yes" required class="mt-1 size-4 shrink-0" />
	<span>{text}</span>
</label>
