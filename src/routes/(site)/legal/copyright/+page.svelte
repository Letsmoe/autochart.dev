<!-- @component The copyright policy: the designated agent, how notices work and repeat infringers. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import LegalPage from '#lib/components/site/LegalPage.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<LegalPage
	title="Copyright"
	summary="Levels on this site are charts made by players. They upload each level with its song and cover, and also 3D models: sabers, and shapes for light shows. If a level, saber or shape uses your work without permission, you can have it taken down, wherever you are and without an account."
	sections={[
		{ id: 'notice', title: 'Send a notice', body: notice },
		{ id: 'agent', title: 'Designated agent', body: agent },
		{ id: 'steps', title: 'What happens', body: steps },
		{ id: 'repeat', title: 'Repeat infringers', body: repeat },
		{ id: 'objections', title: 'Objections', body: objections }
	]}
/>

{#snippet notice()}
	<p>The form asks for everything a notice needs.</p>
	<p><Button href={resolve('takedowns/new')}>Send a copyright notice</Button></p>
{/snippet}

{#snippet agent()}
	<p>Notices under 17 U.S.C. 512(c) can also be sent to:</p>
	<p>
		{data.operator.agentName}<br />
		{data.operator.agentAddress}<br />
		{data.operator.agentEmail}<br />
		{data.operator.agentPhone}
	</p>
	<p>A written notice needs:</p>
	<ul>
		<li>your signature;</li>
		<li>the work concerned;</li>
		<li>the address of the level, saber or shape;</li>
		<li>your postal address, telephone number and mail address;</li>
		<li>
			a statement that you have a good faith belief that the use is not authorised by the owner, its
			agent or the law;
		</li>
		<li>
			a statement that the information is accurate and, under penalty of perjury, that you are
			authorised to act for the owner.
		</li>
	</ul>
{/snippet}

{#snippet steps()}
	<ol>
		<li>
			You confirm your mail address. The level, saber or shape is then taken down automatically.
		</li>
		<li>
			The uploader is told why, with your name, and can send a counter-notice for
			{data.takedown.counterWindowDays} days.
		</li>
		<li>
			A counter-notice is passed to you. Unless you report a court action against the uploader
			within {data.takedown.courtBusinessDays} business days, it returns after 10 to 14 business days.
		</li>
	</ol>
	<p>
		Nobody can upload the same recording again while a notice stands. The site recognises it by its
		sound, also in another file or format. A copy that was sped up or changed in pitch can get past
		that; please report it as well. A saber or shape is only recognised if it is exactly the same
		model.
	</p>
	<p>
		Notices from senders who report unusually many levels, or whose notices did not hold up before,
		are checked by a person first. A knowingly false notice or counter-notice can make you liable
		for damages (17 U.S.C. 512(f)).
	</p>
{/snippet}

{#snippet repeat()}
	<p>
		Every level, saber or shape taken down by a standing notice is a strike against its uploader,
		and moderators can give strikes too. An account with {data.takedown.strikeLimit} strikes within
		{data.takedown.strikeDays} days is suspended: it can no longer sign in, and what it published goes
		offline. A withdrawn or rejected notice, or a counter-notice that was not followed by a court action,
		does not count.
	</p>
{/snippet}

{#snippet objections()}
	<p>
		Both sides can object to a decision for at least six months, through the link in the mail they
		received; a person answers. You can also turn to an out-of-court dispute settlement body
		certified under article 21 of the Digital Services Act, and to the courts.
	</p>
{/snippet}
