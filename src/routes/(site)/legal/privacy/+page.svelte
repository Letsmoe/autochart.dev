<!-- @component What the site stores about its visitors. -->
<script lang="ts">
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
		editor then stay on your device. The server keeps no log of your visits.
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
			sabers and shapes, and your comments. Everybody can see them with your display name. Your ratings
			only show as part of the total. Of the file you upload for a saber or shape only its form, the colours
			and the pictures on it are kept, not what your 3D program wrote about you.
		</li>
		<li>
			<strong>Your statement about a saber or shape:</strong> which words about the rights to it you agreed
			to, and when, to be able to prove it.
		</li>
		<li>
			<strong>What you are working on:</strong> with an account, your unfinished levels and their songs,
			so that you find them on every device. Only you can open them.
		</li>
		<li>
			<strong>Your headsets, if you link any:</strong> when each was linked and last seen, and the songs
			you upload for them, with a fingerprint of their sound. Your headsets also fetch your unfinished
			levels. If you switch on saving to your account in the mod, it also uploads the songs on your headset
			and the levels it made, which become unfinished levels. Only you and your headsets get them back.
		</li>
		<li><strong>Hotkeys:</strong> those you choose in the editor.</li>
	</ul>
	<p>
		To keep the site safe and lawful, which is our legitimate interest and that of other users and
		rights holders (article 6(1)(f) GDPR):
	</p>
	<ul>
		<li><strong>Sign-ins:</strong> with each session, the network address and the browser.</li>
		<li><strong>Against abuse:</strong> counters of attempts per network address.</li>
		<li>
			<strong>Songs:</strong> a fingerprint of the sound of each published song, to recognise songs that
			may not be uploaded. The page for publishing sends a checksum of your song ahead to tell you early;
			it is not kept.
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
	</ul>
	<p>
		There can be no account without a name and a mail address, and a password unless you join
		through another service. The rest is voluntary.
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
			<strong>Browser storage</strong> keeps unfinished levels with their songs, display and sound
			settings and, without an account, your hotkeys. Only unfinished levels go to the site, and
			only if you have an account.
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
				linked headsets and their songs, comments and ratings:
			</strong> until you delete them. Deleting the account deletes all of them.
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
			and what you load. It also stores the published levels, with their songs and covers, sabers and
			shapes in the European Union. Where enabled, it also checks for bots (Turnstile). It is certified
			under the EU–US Data Privacy Framework.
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
