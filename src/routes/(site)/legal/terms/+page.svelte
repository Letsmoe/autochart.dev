<!-- @component The terms of use. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import LegalPage from '#lib/components/site/LegalPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<LegalPage
	title="Terms of use"
	summary="What you agree to when you use this site and when you publish levels on it."
	sections={[
		{ id: 'operator', title: 'Who runs this site', body: operator },
		{ id: 'accounts', title: 'Accounts', body: accounts },
		{ id: 'publishing', title: 'What you publish', body: publishing },
		{ id: 'rankings', title: 'Leaderboards and fair play', body: rankings },
		{ id: 'moderation', title: 'Moderation and takedowns', body: moderation },
		{ id: 'liability', title: 'Liability and law', body: liability },
		{ id: 'changes', title: 'Changes', body: changes }
	]}
/>

{#snippet operator()}
	<p>This site is run by {data.operator.name}, {data.operator.address}.</p>
	<p>
		Contact, also the point of contact under articles 11 and 12 of the Digital Services Act:
		{data.operator.email}. You can write in English or German.
	</p>
{/snippet}

{#snippet accounts()}
	<p>
		The site is free. You have to be at least 16 years old to have an account. Use a mail address
		that is yours, keep your password to yourself, and have only one account.
	</p>
	<p>
		You can delete your account in the settings at any time. We can close an account with 30 days'
		notice by mail, and at once if it breaks these terms.
	</p>
{/snippet}

{#snippet publishing()}
	<p>
		A level is stored here with its song and its cover, and everyone who may see it can play and
		download it. You may only publish songs, covers, charts, names and texts that you made or that
		you have the permission to share. Owning a copy of a song is not such a permission.
	</p>
	<p>
		When you publish, you say why you may share the song. If it is under a public licence, name that
		licence truthfully and link to where the song is from; the level shows both.
	</p>
	<p>
		Your level stays yours. You allow this site, free of charge and everywhere, to store it, to
		convert and copy it as far as that is needed technically, and to show it and offer it for
		download, for as long as it is published here. You allow everyone else to download it, play it
		and change it for themselves. Publishing it elsewhere, or a changed version of it, needs your
		permission. What the song's own licence allows stays allowed.
	</p>
	<p>
		Public and unlisted levels, with their song and cover, can also be played on other websites
		through our embedded preview.
	</p>
	<p>
		You can allow remixes of a level, and switch that off again. While it is allowed, others may
		open a copy of the level in the editor, change it and publish it on this site. As long as your
		level is public, the remix names it and you. Remixes that were started before you switched this
		off stay, also after you delete your level. Whoever publishes a remix needs the right to share
		its song, as for any level.
	</p>
	<p>
		You also allow us to train and improve AutoChart's level generator with the charts of your
		public levels: their notes, their lights and the other objects in them. The training compares
		them with the sound of the song, as far as the song's licence and the law allow that. Drafts,
		unlisted levels, covers and your name are not used. If you delete a level or make it unlisted,
		later trainings go without it; a generator that already learned from it stays as it is.
	</p>
	<p>
		You can invite others to edit an unfinished level with you. They get its song, so only invite
		people to whom you may give it. If you work on somebody else's level, you allow its owner to
		use, change and publish what you add to it, as part of the level and under these terms. The
		owner is responsible for what is published.
	</p>
	<p>
		You can also let others watch how you make a level, by a link or listed for everybody. They hear
		its song, so the same rules apply as for publishing: you need the permission to share it, and
		you say why you may. We may end this for a level that breaks these terms or the law. Those who
		edit a level can hide comments on it.
	</p>
	<p>
		You may publish sabers, and shapes for light shows, that you made or hold the rights to. The
		licence you agree to when you upload one applies to it. We may remove a saber or shape and
		refuse the same model again. You can report each of them on its page.
	</p>
	<p>
		For the picture and the bio of your profile, use only pictures and texts that you made or may
		share. They must not be unlawful, insulting, sexually explicit or misleading, pose as somebody
		else, advertise, or show other people who did not agree to it. We may remove them. Profiles can
		be reported with “Report” on their page.
	</p>
	<p>
		Players whose levels are rated well may be shown on the start page as featured players. You can
		switch this off in the settings, and we may leave an account out. Do not push ratings, for
		example with further accounts.
	</p>
	<p>
		Songs you upload for your headset stay private. Only upload songs that you may copy for
		yourself.
	</p>
	<p>
		Do not publish anything unlawful, insulting or misleading, and do not try to disturb the site or
		get around its limits.
	</p>
{/snippet}

{#snippet rankings()}
	<p>
		Taking part in the leaderboards is voluntary. Your scores have to be your own: played by you, on
		the level as it was published, at normal speed and without help from other programs. Do not send
		made-up, changed or copied plays, play for somebody else, use more than one account, or publish
		levels only to collect points.
	</p>
	<p>
		The site checks plays automatically, and moderators look at the best and at unusual ones. They
		can remove a score, take a level out of the ranking and exclude a player, with a reason that
		they write down. We cannot promise that every unfair score is found.
		<a href={resolve('rankings/how-it-works')} class="text-link">How points and checks work</a>
		is public; we may change the rating of levels and the formula, which changes points and places. Nobody
		has a claim to a place.
	</p>
	<p>
		Report scores only if you have a reason to doubt them. Do not pester others with friend
		requests.
	</p>
{/snippet}

{#snippet moderation()}
	<ul>
		<li>
			Moderators may hide or remove levels and playlists, block songs, give strikes, and suspend
			accounts that break these terms or the law. You learn the reason by mail.
		</li>
		<li>
			Copyright notices take a level down automatically. Every uploaded song is compared by its
			sound with the songs of such levels and with blocked ones, and refused if it is the same
			recording.
		</li>
		<li>
			Accounts that repeatedly infringe are suspended automatically. Do not open a new one then.
		</li>
	</ul>
	<p>
		The <a href={resolve('legal/copyright')} class="text-link">copyright page</a> says how, and how to
		object. Other illegal content can be reported with “Report” on the page of a level, finished or not,
		a profile or a playlist.
	</p>
	<p>You can object to a moderator's decision by writing to {data.operator.email}.</p>
{/snippet}

{#snippet liability()}
	<p>
		This is a private, free project. It can be changed, interrupted or ended at any time, so keep
		copies of your levels.
	</p>
	<p>
		We are fully liable for intent and gross negligence, for injury to life, body or health, and
		where the law does not allow a limit. For slight negligence we are only liable if a duty is
		broken that makes the use of the site possible in the first place and that you can rely on, and
		then only for damage that is typical and foreseeable. Otherwise we are not liable.
	</p>
	<p>
		German law applies. If you live in another country, the protection that its law gives consumers
		and that cannot be waived stays with you.
	</p>
{/snippet}

{#snippet changes()}
	<p>
		We tell account holders by mail at least 30 days before these terms change. If you do not agree,
		you can delete your account before then. Changes that are to your disadvantage in more than
		minor points need your agreement.
	</p>
	<p>Version of {data.operator.termsDate}.</p>
{/snippet}
