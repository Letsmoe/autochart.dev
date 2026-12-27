<!-- @component Who runs the site, as German law asks for. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import LegalPage from '#lib/components/site/LegalPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<LegalPage
	title="Impressum"
	summary="Who runs this site and how to reach them."
	sections={[
		{ id: 'operator', title: 'Angaben gemäß § 5 DDG', body: operator },
		{ id: 'contact', title: 'Kontakt', body: contact },
		{ id: 'point-of-contact', title: 'Kontaktstelle nach Art. 11 und 12 DSA', body: pointOfContact }
	]}
/>

{#snippet operator()}
	<p>{data.operator.name}</p>
	<p>{data.operator.address}</p>
{/snippet}

{#snippet contact()}
	<p>E-Mail: {data.operator.email}</p>
	<p>Telefon: {data.operator.phone}</p>
{/snippet}

{#snippet pointOfContact()}
	<p lang="de">
		Behörden sowie Nutzerinnen und Nutzer erreichen uns direkt unter {data.operator.email}, auf
		Deutsch oder Englisch.
	</p>
	<p>
		Authorities and users can reach us directly at {data.operator.email}, in German or English. For
		copyright, use the
		<a href={resolve('takedowns/new')} class="text-link">form for copyright notices</a>.
	</p>
{/snippet}
