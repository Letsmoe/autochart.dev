import { surql } from 'surrealdb';
import { services } from '#lib/server/app.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	await services().surreal.query(surql`RETURN true`);
	return new Response('ok');
};
