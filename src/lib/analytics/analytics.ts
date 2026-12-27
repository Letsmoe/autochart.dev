/**
 * Usage statistics with PostHog in its cookieless mode: nothing is stored in the browser, visitors are not
 * recognised on another day, and only the events named here are sent. Off without a project key.
 */
import type { PostHog } from 'posthog-js/dist/module.slim.no-external';
import { cleanedEvent, pagePattern } from './cleanedEvent';

/** Also allowed in the Content-Security-Policy, see `vite.config.ts`. */
const analyticsHost = 'https://eu.i.posthog.com';
const declinedKey = 'usage-statistics-declined';
/** Moderators at work are not visitors. */
const uncountedPages = '/admin';

type Details = Record<string, string | number | boolean>;

export type UsageEvent =
	| 'generation finished'
	| 'level opened in editor'
	| 'level exported'
	| 'level published'
	| 'level preview opened'
	| 'level downloaded'
	| 'feedback sent';

let client: Promise<PostHog> | undefined;
let currentPattern = '/';

export function hasDeclined(): boolean {
	return localStorage.getItem(declinedKey) !== null;
}

/** Counts from the next full load on, or at once no longer. */
export function setDeclined(isDeclined: boolean): void {
	if (!isDeclined) {
		localStorage.removeItem(declinedKey);
		return;
	}
	localStorage.setItem(declinedKey, 'yes');
	client = undefined;
}

/** What browsers send for visitors who do not want to be followed. */
function asksNotToTrack(): boolean {
	const { doNotTrack } = navigator;
	const { globalPrivacyControl } = navigator as { globalPrivacyControl?: boolean };
	return doNotTrack === '1' || globalPrivacyControl === true;
}

async function createClient(projectKey: string): Promise<PostHog> {
	const { default: posthog } = await import('posthog-js/dist/module.slim.no-external');
	posthog.init(projectKey, {
		api_host: analyticsHost,
		cookieless_mode: 'always',
		person_profiles: 'never',
		// Clicks would carry what is written on the page, such as names
		autocapture: false,
		capture_pageview: false,
		capture_pageleave: true,
		disable_session_recording: true,
		disable_surveys: true,
		disable_external_dependency_loading: true,
		advanced_disable_flags: true,
		mask_personal_data_properties: true,
		before_send: (event) => {
			// Leaving the page is reported by PostHog itself, even after the visitor has declined
			if (hasDeclined()) return null;
			return cleanedEvent(event, currentPattern, location.origin);
		}
	});
	return posthog;
}

export function startAnalytics(projectKey: string | undefined): void {
	if (!projectKey || client !== undefined || asksNotToTrack() || hasDeclined()) {
		return;
	}
	client = createClient(projectKey);
	client.catch((failure: unknown) => console.warn('No usage statistics', failure));
}

function send(event: string, details: Details): void {
	if (currentPattern.startsWith(uncountedPages)) {
		return;
	}
	client?.then(
		(posthog) => posthog.capture(event, details),
		() => {}
	);
}

export function trackPage(routeId: string | null): void {
	currentPattern = pagePattern(routeId);
	send('$pageview', {});
}

/** `details` must not hold anything a visitor wrote, or that tells who they are. */
export function track(event: UsageEvent, details: Details = {}): void {
	send(event, details);
}
