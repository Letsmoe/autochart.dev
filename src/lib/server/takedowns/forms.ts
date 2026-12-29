/** Reads and validates the forms of the takedown process. Invalid input throws `RequestError`. */
import { formText } from '#lib/shared/formText.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { SubjectReference } from './subjects';
import type { Claim, Claimant, CounterNotice, SubjectKind } from './types';

function field(form: FormData, name: string, label: string, maximum = 200): string {
	const value = formText(form, name).trim();
	if (!value || value.length > maximum) {
		throw new RequestError(400, `${label} is needed, up to ${maximum} characters.`);
	}
	return value;
}

function optionalField(form: FormData, name: string, maximum = 200): string {
	return formText(form, name).trim().slice(0, maximum);
}

function assertTicked(form: FormData, names: string[]) {
	if (names.every((name) => form.get(name) === 'yes')) return;
	throw new RequestError(400, 'Each statement has to be confirmed.');
}

/** Accepts the address of the page of a level, saber or shape, or its path. */
export function subjectFromAddress(address: string): SubjectReference {
	const watched = /\/watch\/([a-f0-9]{32})(?![a-z0-9])/.exec(address);
	if (watched) return { kind: 'openLevel', id: watched[1] };
	const match = /\/(level|saber|shape)s\/([a-z0-9]{8,40})(?![a-z0-9])/.exec(address);
	if (!match) {
		throw new RequestError(400, 'Give the address of the level’s, saber’s or shape’s page.');
	}
	return { kind: match[1] as SubjectKind, id: match[2] };
}

export function levelIdFromAddress(address: string): string {
	const { kind, id } = subjectFromAddress(address);
	if (kind !== 'level') {
		throw new RequestError(400, 'Give the address of the level’s page.');
	}
	return id;
}

export function parseClaimant(form: FormData, clientAddress: string): Claimant {
	const email = field(form, 'email', 'A mail address').toLowerCase();
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
		throw new RequestError(400, 'That does not look like a mail address.');
	}
	return {
		name: field(form, 'name', 'Your full name'),
		organisation: optionalField(form, 'organisation'),
		address: field(form, 'address', 'Your postal address', 500),
		country: field(form, 'country', 'Your country'),
		email,
		phone: optionalField(form, 'phone', 50),
		clientAddress
	};
}

export function parseClaim(form: FormData): Claim {
	assertTicked(form, ['goodFaith', 'accuracy', 'completeness']);
	const claim: Claim = {
		actingFor: 'owner',
		work: field(form, 'work', 'A description of the work', 2000),
		workReference: optionalField(form, 'workReference', 500),
		reason: field(form, 'reason', 'The reason the use is illegal', 2000),
		signature: field(form, 'signature', 'Your signature')
	};
	if (form.get('actingFor') === 'agent') claim.actingFor = 'agent';
	return claim;
}

export function parseCounterNotice(form: FormData): CounterNotice {
	assertTicked(form, ['mistake', 'jurisdiction']);
	return {
		name: field(form, 'name', 'Your full name'),
		address: field(form, 'address', 'Your postal address', 500),
		phone: field(form, 'phone', 'Your telephone number', 50),
		explanation: optionalField(form, 'explanation', 2000),
		signature: field(form, 'signature', 'Your signature')
	};
}

export function parseShortText(form: FormData, name: string, label: string): string {
	return field(form, name, label, 2000);
}
