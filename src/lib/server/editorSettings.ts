/** What an account sets in the editor, so that it finds it on every device. */
import { RecordId, surql } from 'surrealdb';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import { hotkeyPattern, type HotkeyChoices } from '#lib/shared/hotkeys.ts';
import { RequestError } from './requestError';

const mostActions = 100;
const mostKeysPerAction = 4;
const actionId = /^[a-zA-Z]{1,40}$/;

function isKeyList(keys: unknown): keys is string[] {
	if (!Array.isArray(keys) || keys.length > mostKeysPerAction) return false;
	return keys.every((key) => typeof key === 'string' && hotkeyPattern.test(key));
}

/** Checks the form only: which actions exist is the editor's business, and it ignores others. */
export function parseHotkeys(value: unknown): HotkeyChoices {
	const refusal = new RequestError(400, 'These hotkeys cannot be saved.');
	if (typeof value !== 'object' || value === null || Array.isArray(value)) throw refusal;
	const entries = Object.entries(value);
	const valid = entries.every(([action, keys]) => actionId.test(action) && isKeyList(keys));
	if (!valid || entries.length > mostActions) throw refusal;
	return Object.fromEntries<string[]>(entries);
}

function settingsRecord(userId: string): RecordId {
	return new RecordId('editorSettings', userId);
}

export async function readHotkeys(database: Queryable, userId: string): Promise<HotkeyChoices> {
	const found = await queryFirst<{ hotkeys: HotkeyChoices }>(
		database,
		surql`SELECT hotkeys FROM ${settingsRecord(userId)}`
	);
	if (!found) return {};
	return found.hotkeys;
}

export async function saveHotkeys(
	database: Queryable,
	userId: string,
	hotkeys: HotkeyChoices
): Promise<void> {
	await database.query(
		surql`UPSERT ${settingsRecord(userId)} CONTENT ${{ hotkeys, updatedAt: new Date() }}`
	);
}

/** For the deletion of an account. */
export async function removeEditorSettings(database: Queryable, userId: string): Promise<void> {
	await database.query(surql`DELETE ${settingsRecord(userId)}`);
}
