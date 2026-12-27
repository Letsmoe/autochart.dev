/** Checks the form of what somebody wants on their profile; whether it exists is for the service. */
import type { SaberChoice } from '#lib/elements/levelData.ts';
import { stages } from '#lib/preview/stages/catalog.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { formText } from '#lib/shared/formText.ts';
import { bioLength, type ProfileChoices } from '#lib/shared/profiles.ts';

const colorPattern = /^#[0-9a-f]{6}$/;
const recordIdPattern = /^[a-z0-9-]{1,60}$/i;
/** Control characters but the line break, and those that turn the reading direction around. */
const unwantedCharacters = /(?!\n)[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu;

/** Plain text; more than one empty line in a row is one. */
export function parseBio(text: string): string {
	const bio = text
		.replaceAll('\r\n', '\n')
		.replace(unwantedCharacters, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	// Counted like the database does, where an emoji is one character
	if ([...bio].length > bioLength) {
		throw new RequestError(400, `A bio may have ${bioLength} characters.`);
	}
	return bio;
}

function parseColor(text: string): string {
	const color = text.toLowerCase();
	if (color && !colorPattern.test(color)) {
		throw new RequestError(400, 'A colour looks like #35c2ff.');
	}
	return color;
}

function parseStage(environmentName: string): string {
	const known = stages.some((stage) => stage.environmentName === environmentName);
	if (environmentName && !known) throw new RequestError(400, 'There is no such stage.');
	return environmentName;
}

function parseSaber(source: string, id: string): SaberChoice | undefined {
	if (!source && !id) return undefined;
	if ((source !== 'own' && source !== 'published') || !recordIdPattern.test(id)) {
		throw new RequestError(400, 'There is no such saber.');
	}
	return { source, id };
}

/** From the fields `bio`, `color`, `stage`, `favouriteLevelId`, `saberSource` and `saberId`. */
export function parseProfile(form: FormData): ProfileChoices {
	return {
		bio: parseBio(formText(form, 'bio')),
		color: parseColor(formText(form, 'color')),
		stage: parseStage(formText(form, 'stage')),
		favouriteLevelId: formText(form, 'favouriteLevelId'),
		saber: parseSaber(formText(form, 'saberSource'), formText(form, 'saberId'))
	};
}
