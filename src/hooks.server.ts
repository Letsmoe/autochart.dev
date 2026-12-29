/**
 * Server start and the request pipeline: body size limit, visitor address, Better Auth's routes, session and
 * security headers.
 */
import { building } from '$app/env';
import * as environment from '$app/env/private';
import { getRequestEvent } from '$app/server';
import type { RequestEvent } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { permissionsOf } from '#lib/server/admin/team.ts';
import { services, startServices } from '#lib/server/app.ts';
import {
	clientAddressHeader,
	resolveClientAddress,
	withClientAddress
} from '#lib/server/security/clientAddress.ts';
import { applySecurityHeaders, isFramable } from '#lib/server/security/headers.ts';

/** Everything is small but levels and changes to them, sabers, shapes, songs and pictures. */
const ordinaryBodyBytes = 200_000;
const uploadPath =
	/^(\/api\/levels(-in-progress)?(\/[^/]+(\/song|\/live)?)?|\/api\/sabers|\/api\/shapes|\/api\/stages|\/api\/headset-songs|\/api\/v1\/headset\/(songs|plays|published|levels\/[^/]+)|\/api\/profile\/picture|\/admin\/songs|\/admin\/challenges)$/;

export const init: ServerInit = async () => {
	if (building) return;
	await startServices(environment, [sveltekitCookies(getRequestEvent)]);
};

function isTooLarge(event: RequestEvent): boolean {
	if (uploadPath.test(event.url.pathname)) return false;
	return Number(event.request.headers.get('content-length')) > ordinaryBodyBytes;
}

async function loadSession(event: RequestEvent) {
	const headers = new Headers(event.request.headers);
	headers.set(clientAddressHeader, event.locals.clientAddress);
	const session = await services().auth.api.getSession({ headers });
	if (!session || session.user.suspended) return;
	const { user } = session;
	event.locals.user = user;
	if (user.role !== 'moderator') return;
	const permissions = await permissionsOf(services().surreal, user.id);
	event.locals.user = { ...user, permissions };
}

async function respond(event: RequestEvent, resolve: Parameters<Handle>[0]['resolve']) {
	const { auth } = services();
	if (event.url.pathname.startsWith('/api/auth/')) {
		return auth.handler(withClientAddress(event.request, event.locals.clientAddress));
	}
	// A framed page knows no visitor, so that there is nothing to act for
	if (!isFramable(event.url)) {
		await loadSession(event);
	}
	return resolve(event);
}

export const handle: Handle = async ({ event, resolve }) => {
	if (building) return resolve(event);
	if (isTooLarge(event)) return new Response('The request is too large.', { status: 413 });
	event.locals.clientAddress = resolveClientAddress(
		event.request.headers,
		() => event.getClientAddress(),
		services().settings.trustCloudflare
	);
	const response = await respond(event, resolve);
	const hasSession = event.locals.user !== undefined || event.url.pathname.startsWith('/api/auth/');
	const headers = new Headers(response.headers);
	applySecurityHeaders(headers, event.url, hasSession);
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers
	});
};
