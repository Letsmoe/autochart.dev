<!-- @component The form fields for what a saber's maker says about it, and who sees it. -->
<script lang="ts">
	import { Field, Select } from '#lib/components/ui/index.ts';
	import { saberLimits } from '#lib/sabers/model.ts';
	import type { Visibility } from '#lib/shared/catalogue.ts';

	interface Props {
		/** What is stored so far; missing for a new saber. */
		saber?: { title: string; description: string; visibility: Visibility };
	}

	let { saber }: Props = $props();

	const visibilityOptions = [
		{ value: 'draft', label: 'Draft: only you' },
		{ value: 'unlisted', label: 'Unlisted: anyone with the link' },
		{ value: 'public', label: 'Public: listed for everyone' }
	];
</script>

<Field
	label="Name"
	name="title"
	value={saber?.title}
	maxlength={saberLimits.titleLength}
	required
/>
<Field
	label="Description"
	name="description"
	multiline
	value={saber?.description}
	maxlength={saberLimits.descriptionLength}
/>
<Select
	label="Visibility"
	name="visibility"
	options={visibilityOptions}
	value={saber?.visibility || 'public'}
/>
