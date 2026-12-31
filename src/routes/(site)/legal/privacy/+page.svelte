<!-- @component What the site stores about its visitors. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import StatisticsChoice from '#lib/analytics/StatisticsChoice.svelte';
	import LegalPage from '#lib/components/site/LegalPage.svelte';
	import type { LegalSection } from '#lib/components/site/legalSection.ts';
	import { socialNames } from '#lib/shared/socialProviders.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const alternatives = new Intl.ListFormat('en', { type: 'disjunction' });
	/** Such as "Google or GitHub"; empty if the site offers none. */
	let signInServices = $derived(
		alternatives.format(data.signInProviders.map((provider) => socialNames[provider]))
	);

	let optionalSections = $derived.by(() => {
		const sections: LegalSection[] = [];
		if (data.posthogKey) {
			sections.push({ id: 'statistics', title: 'Usage statistics', body: statistics });
		}
		if (data.takesFeedback) {
			sections.push({ id: 'feedback', title: 'Feedback', body: feedback });
		}
		return sections;
	});
</script>

<LegalPage
	title="Privacy notice"
	summary="What this site stores about you, who else sees it, and what you can do about it. There is no advertising, and nobody follows you to other sites."
	sections={[
		{ id: 'responsible', title: 'Who is responsible', body: responsible },
		{ id: 'stored', title: 'What is stored, and why', body: stored },
		{ id: 'rankings', title: 'Leaderboards and recordings', body: rankings },
		{ id: 'friends', title: 'Friends and suggestions', body: friends },
		{ id: 'following', title: 'Following and notifications', body: following },
		{ id: 'activity', title: 'Activity log', body: activity },
		...optionalSections,
		{ id: 'notices', title: 'Copyright notices', body: notices },
		{ id: 'browser', title: 'In your browser', body: browser },
		{ id: 'retention', title: 'How long it is kept', body: retention },
		{ id: 'others', title: 'Others involved', body: others },
		{ id: 'automatic', title: 'What is decided automatically', body: automatic },
		{ id: 'rights', title: 'Your rights', body: rights }
	]}
/>

{#snippet responsible()}
	<p>{data.operator.name}, {data.operator.address}, {data.operator.email}.</p>
{/snippet}

{#snippet stored()}
	<p>
		You can browse, play previews and use the editor without an account. Songs you open in the
		editor then stay on your device. The server keeps no log of visits without an account.
	</p>
	<p>
		To give you an account and publish your levels, as agreed in the terms (article 6(1)(b) GDPR):
	</p>
	<ul>
		<li><strong>Account:</strong> display name, mail address, a hash of your password.</li>
		{#if signInServices}
			<li>
				<strong>If you join through {signInServices}:</strong> your name and mail address from there,
				your account number with the service, and its access keys, encrypted.
			</li>
		{/if}
		<li>
			<strong>What you publish:</strong> your levels with their songs, covers and the names in them, your
			sabers and shapes, the note patterns and stages you share, and your comments. Everybody can see
			them with your display name. Your ratings only show as part of the total and in who is featured.
			Of the file you upload for a saber or shape only its form, the colours and the pictures on it are
			kept, not what your 3D program wrote about you. A level that uses a shared stage names who made
			the stage.
		</li>
		<li>
			<strong>Your profile, as far as you fill it in:</strong> picture, bio, colour, stage, favourite
			level and saber. Everybody can see them, the picture also next to your name elsewhere on the site.
			The picture is written anew as a small square, so nothing else the file held, such as where a photo
			was taken, is kept.
		</li>
		<li>
			<strong>Badges:</strong> for what you have published here, such as your first level or ten made
			by hand. The site works them out from what it stores anyway. Everybody can see them on your profile
			unless you hide them there.
		</li>
		<li>
			<strong>Your statement about a saber or shape:</strong> which words about the rights to it you agreed
			to, and when, to be able to prove it.
		</li>
		<li>
			<strong>What you are working on:</strong> with an account, your unfinished levels and their songs,
			so that you find them on every device. Only you can open them, whoever you invite to edit one, and
			those you let watch one. With them it keeps earlier versions of their charts, so that you can go
			back; only the owner of a level can open those.
		</li>
		<li>
			<strong>Editing together:</strong> who edits a level with whom, and whether they want to be named
			on it. If they do, everybody can see their display name on the published level. While a level is
			open, the others who edit it see your name, where you are in the song and what you have selected.
			That is passed on and not stored, and neither is who made which change.
		</li>
		<li>
			<strong>Letting others watch:</strong> if you show an unfinished level by a link or to everybody,
			the site stores that, and what you say about the rights to its song. Those who watch see the level,
			hear the song, and see your display name and where you are in the song. The others who edit it are
			only called “Mapper” there, unless they want to be named. Who watches is not stored. The site counts
			the open connections, also for each network address, and those who edit see how many there are.
		</li>
		<li>
			<strong>Comments on unfinished levels:</strong> what you write about a part of the song. Everybody
			who may watch or edit the level sees it with your display name and picture. Those who edit it can
			hide it.
		</li>
		<li>
			<strong>Remixes you start:</strong> which level you copied and where its notes were, to name the
			original when you publish. This stays until you delete your account.
		</li>
		<li>
			<strong>Your headsets, if you link any:</strong> when each was linked and last seen, and the songs
			you upload for them, with a fingerprint of their sound. Your headsets also fetch your unfinished
			levels, and we keep which version each has and since when. If you switch on saving to your account
			in the mod, it also uploads the songs on your headset and the levels it made, which become unfinished
			levels. Only you and your headsets get them back. If you send somebody’s dare link to your headset,
			we keep which link it was, so that your headset can fetch it. The PC version keeps the key to your
			account and plays that were not sent yet in a private folder on your computer. Signing out deletes
			both.
		</li>
		<li>
			<strong>Weekly challenge:</strong> which level you entered and which one you voted for. Entries
			are public with your display name. Your vote only shows as part of the total, after voting ends.
		</li>
		<li><strong>Hotkeys:</strong> those you choose in the editor.</li>
		<li>
			<strong>Your playlists:</strong> their titles, descriptions and levels, and which playlists you
			sent to your headsets. You choose who can see each one: only you, anyone with its link or everybody,
			with your display name.
		</li>
		<li>
			<strong>Patterns:</strong> those you save in the editor, with their names and tags. Until you share
			one, only you can see it.
		</li>
		<li>
			<strong>Stages:</strong> those you save in the editor, with their names and a picture of each. Until
			you share one, only you can see it.
		</li>
	</ul>
	<p>
		To keep the site safe and lawful, which is our legitimate interest and that of other users and
		rights holders (article 6(1)(f) GDPR):
	</p>
	<ul>
		<li><strong>Sign-ins:</strong> with each session, the network address and the browser.</li>
		<li><strong>Against abuse:</strong> counters of attempts per network address.</li>
		<li>
			<strong>Updates of the mod:</strong> when the game starts, the mod asks this site for a newer version
			and sends nothing about you with it.
		</li>
		<li>
			<strong>Songs:</strong> a fingerprint of the sound of each published song, to recognise songs that
			may not be uploaded. The page for publishing sends a checksum of your song ahead to tell you early;
			it is not kept.
		</li>
		<li>
			<strong>Previews on other websites:</strong> they can show a level's preview in a frame. Opening
			such a page loads the frame from us, so your network address and, as your browser sends it, the
			address of that website reach us. The frame does not sign you in and is not counted in the usage
			statistics.
		</li>
		<li>
			<strong>Reports:</strong> what you write and, if you give it, your mail address or your account.
		</li>
		<li>
			<strong>Moderation:</strong> strikes, suspensions and other decisions, with the reason, the date
			and who decided.
		</li>
		<li>
			<strong>Improving the generator:</strong> the charts of public levels, without your name, to train
			it with.
		</li>
		<li>
			<strong>Featured players:</strong> the start page shows players whose public levels were rated well
			in the past 7 days, with name and picture. You can switch this off for yourself in the settings.
		</li>
	</ul>
	<p>
		There can be no account without a name and a mail address, and a password unless you join
		through another service. The rest is voluntary.
	</p>
{/snippet}

{#snippet rankings()}
	<p>
		Only if you agree to it, on the page for linking a headset or in the settings (article 6(1)(a)
		GDPR). Without that the mod sends no scores.
	</p>
	<ul>
		<li>
			<strong>What is sent after each finished level of this site:</strong> the score, and a recording
			of the play: where your head and both sabers were up to 60 times a second, when and how each note
			was cut, whether you play left-handed, and the versions of the game and the mod.
		</li>
		<li>
			<strong>What everybody can see:</strong> your display name, scores, accuracy, misses, points, the
			date, how many plays you have sent, your place and how it changed within a week, and your country
			if you enter one. For plays on a leaderboard also a replay: anybody can watch how your head and
			sabers moved, and can download the recording it is made from.
		</li>
		<li>
			<strong>Dare links, only if you make one:</strong> for one of your plays you can make a link with
			an address that is hard to guess. Everybody who has it sees that score with your name, can race
			its ghost, also after you have played better, and can send it to their headset. Its page shows who
			has played better on that leaderboard since. You can switch a link off at any time.
		</li>
		<li>
			<strong>Badges from plays:</strong> for a full combo, for 95% accuracy, or for a level of yours
			that 10 players have played, only while you take part. They show on your profile unless you hide
			them there, and are deleted when you take your agreement back.
		</li>
		<li>
			<strong>What the recordings are for:</strong> to check that a play is genuine and to show it as
			a replay. When you play a level you published yourself, the site also keeps which of its notes you
			hit and missed, to show you in the editor where you miss. For nothing else are they used unless
			you allow your progress, the level hints or the training below. The site works out the score from
			them, compares them with other recordings to find copies, and looks for movement that people cannot
			make. Recordings a moderator has confirmed also teach a small model to tell genuine plays from cheated
			ones. Moderators can open all of them. The site does not use them to recognise you or to learn anything
			about your body or health.
		</li>
		<li>
			<strong>Your progress, only if you allow it separately:</strong> the site then shows you, and nobody
			else, how your accuracy, speed and difficulty change from week to week, worked out from your scores
			and their levels. From every play you send from then on, it also reads how many notes each hand
			had and which share of their cut points it got, and keeps these numbers beside your score. You can
			take part in the leaderboards without this, and stop it in the settings at any time. The numbers
			for your hands are then deleted.
		</li>
		<li>
			<strong>Level hints, only if you allow them separately:</strong> for every play you send from then
			on, the site keeps which notes you hit and missed, as numbers beside your score. The level’s maker
			sees in the editor how often players missed a note, counted over at least five players who allow
			this, without names or recordings. You can take part in the leaderboards without this, and stop
			it in the settings at any time. What was kept is then deleted, except for levels you published yourself.
		</li>
		<li>
			<strong>Training, only if you allow it separately:</strong> your recordings, without your name,
			then also help improve AutoChart’s automatic previews and other features. Today they teach a small
			model how players move their sabers, which moves the sabers in previews. You can take part in the
			leaderboards without this, and stop it in the settings at any time. Later trainings then go without
			your recordings; a model that already learned from them stays as it is, and holds no recordings.
		</li>
		<li>
			<strong>Level suggestions, only if you switch them on:</strong> the stars of the levels you played,
			your accuracy, misses and the dates of those plays are used to suggest levels and to show you whether
			a level is easy, right or hard for you. Only you see this, on the site and on your linked headsets.
			Nothing about the result is stored, only when you switched it on. You can switch it off in the settings
			at any time.
		</li>
		<li>
			<strong>What else is stored:</strong> when you agreed and to which text, the numbers the checks
			worked out, what others wrote when they reported a play, and decisions of moderators.
		</li>
	</ul>
	<p>
		You can take your agreement back at any time in the
		<a href={resolve('settings/rankings')} class="text-link">settings</a>. Your scores then leave
		all leaderboards at once and your recordings are deleted. What happened before stays lawful.
	</p>
{/snippet}

{#snippet friends()}
	<p>
		To let you be friends with other players, as agreed in the terms (article 6(1)(b) GDPR), the
		site stores who asked whom, who are friends, and whom you have blocked. Only the two of you see
		a request or a friendship. Nobody is told that you blocked them.
	</p>
	<p>
		A linked headset shows your friends and their requests, and of your friends’ plays only those
		that are on the leaderboards.
	</p>
	{#if data.offersDiscord}
		<p>
			You can link your Discord account so that friends can write to you there, with your consent
			(article 6(1)(a) GDPR). Discord then learns that you use this site, and tells us your Discord
			name and account number. We store these two and show them only to your friends. Unlinking on
			the
			<a href={resolve('friends')} class="text-link">friends page</a> or deleting your account deletes
			them.
		</p>
	{/if}
	<p>
		To suggest players to each other, the site compares which levels you rated and played, your
		points, and friends you have in common. That is our and other players' legitimate interest in
		finding people to play with (article 6(1)(f) GDPR). A suggestion comes with a reason such as
		“You both like 3 of the same levels” or “Similar level of play”, but never says which levels.
		You can stop being suggested in the
		<a href={resolve('settings/rankings')} class="text-link">settings</a>.
	</p>
{/snippet}

{#snippet following()}
	<p>
		To let you follow mappers and to tell you about their new levels, as agreed in the terms
		(article 6(1)(b) GDPR), the site stores whom you follow and your notifications. Messages from us
		and the moderators about your account, plays and uploads are among them. Everybody can see how
		many followers a player has, but nobody sees who they are, not even that player.
	</p>
{/snippet}

{#snippet activity()}
	<p>
		For accounts, the site records what was done and when: signing in, generating a level in the
		browser, opening one in the editor, exporting, publishing, downloading, rating, commenting,
		linking a headset, syncing songs and levels, and playing. With it goes which level, saber or
		shape it was about.
	</p>
	<p>
		It records no network address, nothing you search for and nothing you write. Only the site's
		administrators can read it, and moderators whom they gave the right to. After 90 days, or with
		your account, it is deleted.
	</p>
	<p>
		We use it to see which functions help people and where they get stuck, to answer questions about
		an account, and to notice misuse. That is our legitimate interest (article 6(1)(f) GDPR).
		<strong>
			You can object at any time, without giving a reason, in the
			<a href={resolve('settings/rankings')} class="text-link">settings</a>.
		</strong>
		Nothing more is recorded then, and what was recorded is deleted at once.
	</p>
{/snippet}

{#snippet statistics()}
	<p>
		We count which kinds of pages are opened and which functions are used, to see what works and
		what to improve. That is our legitimate interest (article 6(1)(f) GDPR). PostHog, Inc. does the
		counting for us on servers in the European Union.
	</p>
	<ul>
		<li>
			<strong>What is sent:</strong> the kind of page, such as “a level”, but not which one; that a level
			was opened, generated, exported, downloaded or published, and how long generating took; the site
			you came from; your browser, system, language and screen size.
		</li>
		<li>
			<strong>What is not sent:</strong> your name, mail address or account, songs, levels, what you search
			for or write.
		</li>
		<li>
			<strong>How visitors are counted:</strong> your network address reaches PostHog with each message.
			PostHog turns it, your browser's name and the date into a number that cannot be turned back, and
			throws the address away before it saves anything. The next day the number is another one, so nobody
			can see whether you came back.
		</li>
		<li>
			<strong>In your browser</strong> nothing is stored for this, which is why there is no banner.
		</li>
	</ul>
	<p>
		You can object here at any time. The settings “Do Not Track” and “Global Privacy Control” of
		your browser have the same effect.
	</p>
	<div class="mt-4"><StatisticsChoice /></div>
{/snippet}

{#snippet feedback()}
	<p>
		What you send through the feedback form becomes a public entry on GitHub (GitHub, Inc., USA),
		where everybody can read it. It says nothing about who sent it, and which browser and system you
		use only if you leave that ticked. The site itself does not keep it. We read and answer feedback
		out of our legitimate interest in improving the site (article 6(1)(f) GDPR). Write to us if an
		entry of yours should be deleted.
	</p>
{/snippet}

{#snippet notices()}
	<p>
		Of a copyright notice or counter-notice the site stores the name, postal address, mail address,
		telephone number, statements and signature, the network address of a notice's sender, and a log
		of every step. The law asks for these details, and they are needed to settle claims (article
		6(1)(c) and (f) GDPR).
	</p>
	<p>
		The uploader learns the sender's name or organisation, the work and the reason. A counter-notice
		is passed to the sender of the notice with everything entered in it, as the law requires.
	</p>
{/snippet}

{#snippet browser()}
	<ul>
		<li>
			<strong>One cookie</strong> keeps you signed in. It is needed for that, so there is no banner asking
			about it.
		</li>
		<li>
			<strong>Browser storage</strong> keeps unfinished levels with their songs and earlier versions
			of them, changes to shared levels until the site has them, display and sound settings and,
			without an account, your hotkeys and patterns. Only unfinished levels, their versions, those
			changes and patterns go to the site, and only if you have an account.
			{#if data.posthogKey}
				If you object to the usage statistics, that is kept there too.
			{/if}
			{#if data.googleClientId}
				So is that you have chosen to sign in through Google, to offer it again.
			{/if}
		</li>
	</ul>
{/snippet}

{#snippet retention()}
	<ul>
		<li>
			<strong>
				Account, levels, unfinished ones too, sabers and shapes with your statements about them,
				patterns, stages, linked headsets and their songs, comments, ratings, playlists, challenge
				entries and votes:
			</strong> until you delete them. Deleting the account deletes all of them.
		</li>
		<li>
			<strong>Profile:</strong> until you change or remove it, or delete your account. A moderator can
			remove the picture or the bio.
		</li>
		<li>
			<strong>Editing together:</strong> until you leave the level, its owner removes you or deletes it,
			or you delete your account. What you changed stays in the level. You can take your name off a published
			level on its page.
		</li>
		<li>
			<strong>Letting others watch:</strong> you can stop it at any time, and publishing the level ends
			it. What you said about the song is kept until you delete the unfinished level.
		</li>
		<li>
			<strong>Comments on unfinished levels:</strong> until you delete them or your account, or the unfinished
			level is deleted. The replies to a comment go with it.
		</li>
		<li>
			<strong>Scores:</strong> until you take back your agreement or delete your account.
		</li>
		<li>
			<strong>Recordings of plays:</strong> while the play is one of your 30 best, among the first ten
			of its leaderboard, or waits for a moderator; other best plays for a week. Plays you have beaten
			lose theirs within an hour or so, plays a moderator removed after 30 days. A play with a dare link
			keeps its recording while the link is on, and a play a moderator has confirmed keeps it as long
			as the score. Taking back your agreement deletes all of them at once.
		</li>
		<li>
			<strong>Dare links:</strong> until you switch them off, take back your agreement or delete your
			account. A link sent to a headset is kept until you send another one, at most 7 days.
		</li>
		<li>
			<strong>Numbers for your hands:</strong> with the score, also after its recording is gone. Stopping
			your progress, taking back your agreement or deleting your account deletes them.
		</li>
		<li>
			<strong>Which notes you hit and missed:</strong> with the score, also after its recording is gone.
			Stopping the level hints deletes it, except for levels you published yourself; taking back your
			agreement deletes all of it.
		</li>
		<li>
			<strong>Friends and blocks:</strong> until you end them. A refused or withdrawn request is remembered,
			so that nobody is asked again and again, until one of the two accounts is deleted.
		</li>
		<li>
			<strong>Badges:</strong> while what earned them is there. One that is not from plays is remembered
			after that without being shown, so that it is not announced twice, until you delete your account.
		</li>
		<li>
			<strong>Following:</strong> until you stop, or one of the two accounts is deleted.
		</li>
		<li>
			<strong>Notifications:</strong> 30 days after you read them, and 90 days at most.
		</li>
		<li><strong>Activity log:</strong> 90 days, or until you object.</li>
		<li>
			<strong>Being excluded from the leaderboards:</strong> until a moderator takes it back or you delete
			your account, even without your agreement to the leaderboards, so that it cannot be undone by agreeing
			again.
		</li>
		<li><strong>Sessions:</strong> until you sign out, or 7 days after your last visit.</li>
		<li><strong>Counters against abuse:</strong> about a day.</li>
		<li>
			<strong>Strikes, moderators' decisions and settled reports:</strong>
			{data.retention.recordYears} years. The log of decisions keeps the name of a deleted account for
			that time.
		</li>
		<li>
			<strong>Copyright notices:</strong>
			{data.retention.recordYears} years after the last step, the usual time within which claims can be
			made. After that a notice is deleted, or, where the level stays down, everything about its sender
			and its text. If a court action was reported, the notice is kept until the case is over.
		</li>
		<li>
			<strong>Notices nobody confirmed:</strong>
			{data.retention.unconfirmedDays} days.
		</li>
		<li>
			<strong>Fingerprints:</strong> as long as a level uses the song, or it is blocked. They say nothing
			about a person.
		</li>
		{#if data.posthogKey}
			<li>
				<strong>Usage statistics:</strong> one year.
			</li>
		{/if}
		{#if data.takesFeedback}
			<li><strong>Feedback:</strong> on GitHub, until it is deleted there.</li>
		{/if}
		<li><strong>Backups:</strong> 30 days. What you delete is gone from them after that.</li>
	</ul>
{/snippet}

{#snippet others()}
	<ul>
		<li>
			<strong>Hetzner Online GmbH,</strong> Germany, runs the server for us.
		</li>
		<li>
			<strong>Cloudflare, Inc.,</strong> USA, delivers the site for us and so sees your network address
			and what you load. It also stores the published levels, with their songs and covers, sabers, shapes
			and profile pictures in the European Union. Where enabled, it also checks for bots (Turnstile).
			It is certified under the EU–US Data Privacy Framework.
		</li>
		<li>{data.operator.mailProvider}, sends the site's mails for us.</li>
		{#if data.posthogKey}
			<li>
				<strong>PostHog, Inc.,</strong> USA, counts visits for us on servers in Germany, see
				<a href="#statistics" class="text-link">usage statistics</a>. Its staff outside the European
				Union can access them where needed, for which it has agreed to the EU's standard contractual
				clauses.
			</li>
		{/if}
		{#if data.takesFeedback}
			<li>
				<strong>GitHub, Inc.,</strong> USA, publishes what you send through the feedback form, see
				<a href="#feedback" class="text-link">feedback</a>.
			</li>
		{/if}
		{#if signInServices}
			<li>
				<strong>{signInServices},</strong> only if you choose to sign in there: the service then
				learns that you use this site.
				{#if data.googleClientId}
					Once you have chosen Google in a browser, Google's sign-in banner loads there while you
					are signed out, so Google sees which of our pages you open then.
				{/if}
			</li>
		{/if}
	</ul>
	{#if data.donationUrl}
		<p>
			The link to our donation page leads to another site with a privacy notice of its own. Nothing
			is sent there before you follow it.
		</p>
	{/if}
{/snippet}

{#snippet automatic()}
	<p>
		A confirmed copyright notice takes a level, saber or shape down, and an account with too many
		strikes is suspended, without a person deciding first. You are told by mail and can object; a
		person then decides.
	</p>
	<p>
		A play whose recording contradicts itself is not accepted. Unusual ones wait for a moderator; no
		player is excluded without a person deciding it.
	</p>
{/snippet}

{#snippet rights()}
	<p>
		You can change your data and delete your account in the settings. You also have the right to:
	</p>
	<ul>
		<li>learn what is stored about you, and get a copy of it (articles 15 and 20 GDPR);</li>
		<li>have it corrected, deleted or restricted (articles 16 to 18);</li>
		<li>
			<strong>object to anything we do out of legitimate interest</strong>, for reasons that arise
			from your situation (article 21).
		</li>
	</ul>
	<p>Write to {data.operator.email} for that.</p>
	<p>
		You can also complain to a data protection authority, for example the one where you live or
		work, or the one responsible for us.
	</p>
{/snippet}
