<!-- @component The uploader's counter-notice to a takedown. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import Statement from './Statement.svelte';

	interface Props {
		statements: { mistake: string; jurisdiction: string };
	}

	let { statements }: Props = $props();
</script>

<form
	method="post"
	action="?/counter"
	class="panel reading flex flex-col gap-4"
	{@attach enhance(
		() =>
			({ update }) =>
				update({ reset: false })
	)}
>
	<h2 class="text-lg font-bold">Counter-notice</h2>
	<p class="text-sm text-muted">
		Send this only if it was taken down by mistake or misidentification. Everything you enter here,
		including your address and telephone number, is passed to the sender of the notice. A false
		statement can make you liable.
	</p>
	<Field label="Full name" name="name" autocomplete="name" maxlength={200} required />
	<Field label="Postal address" name="address" multiline rows={3} maxlength={500} required />
	<Field label="Telephone" name="phone" type="tel" autocomplete="tel" maxlength={50} required />
	<Field label="Explanation (optional)" name="explanation" multiline maxlength={2000} />
	<Statement name="mistake" text={statements.mistake} />
	<Statement name="jurisdiction" text={statements.jurisdiction} />
	<Field label="Signature" name="signature" hint="Type your full name." required />
	<Button type="submit">Send counter-notice</Button>
</form>
