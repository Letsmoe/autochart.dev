<!-- @component The tags of a level: typed, or chosen from common ones. -->
<script lang="ts">
	import { TagInput } from '#lib/components/ui/index.ts';
	import { levelLimits } from '#lib/shared/catalogue.ts';
	import { suggestedTags } from '#lib/shared/tagText.ts';

	let { tags = [] }: { tags?: string[] } = $props();
</script>

<TagInput
	label="Tags"
	name="tags"
	{tags}
	limit={levelLimits.tagCount}
	maxlength={levelLimits.tagLength}
	placeholder="Pick up to five, or type your own"
	suggestions={suggestedTags}
/>
