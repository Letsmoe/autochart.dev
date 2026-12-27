import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageServerLoad } from './$types';

/** An account's levels are listed where new ones are made. */
export const load: PageServerLoad = () => redirect(308, resolve('/editor'));
