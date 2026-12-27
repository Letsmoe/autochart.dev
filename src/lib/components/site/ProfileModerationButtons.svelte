<!-- @component A moderator's buttons to take the picture or bio off a profile, with the reason for its owner and the log. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button, Field } from '#lib/components/ui/index.ts';

	/** The account. The page needs the actions `removePicture` and `removeBio`. */
	let { targetId }: { targetId: string } = $props();
</script>

<form method="post" class="flex flex-col gap-3" {@attach enhance()}>
	<input type="hidden" name="targetId" value={targetId} />
	<Field label="Reason, mailed to the owner" name="note" maxlength={1000} />
	<div class="flex flex-wrap gap-2">
		<Button type="submit" variant="danger" size="small" formaction="?/removePicture">
			Remove picture
		</Button>
		<Button type="submit" variant="danger" size="small" formaction="?/removeBio">Remove bio</Button>
	</div>
</form>
