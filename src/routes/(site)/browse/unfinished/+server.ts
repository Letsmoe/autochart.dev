import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { RequestHandler } from './$types';

/** The unfinished levels are a filter of the browse page; links to this address keep working. */
export const GET: RequestHandler = ({ url }) => {
	const parameters = new URLSearchParams(url.search);
	parameters.set('state', 'unfinished');
	redirect(308, `${resolve('/(site)/browse')}?${parameters}`);
};
