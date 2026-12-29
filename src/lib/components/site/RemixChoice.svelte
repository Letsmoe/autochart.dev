<!-- @component Whether others may remix a level, as part of a form. -->
<script lang="ts">
	import { Checkbox } from '#lib/components/ui/index.ts';

	let { isAllowed }: { isAllowed: boolean } = $props();
</script>

<input type="hidden" name="remixAllowed" value="no" />
<label class="flex items-start gap-2 text-sm">
	<Checkbox name="remixAllowed" value="yes" checked={isAllowed} />
	Others may remix this level
</label>
