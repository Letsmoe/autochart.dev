import { describe, expect, it } from 'vitest';
import { rankOwners, type OwnerRating } from '#lib/server/profiles/featuredPlayers.ts';
import { parseBio, parseProfile } from '#lib/server/profiles/profileInput.ts';
import { limitedCrop, squareOf, wholeCrop } from '#lib/shared/cropSquare.ts';
import {
	contrastBetween,
	inkColor,
	inkOn,
	mixColors,
	mutedColor,
	panelOpacity,
	profileShades
} from '#lib/shared/profileColors.ts';

const channels = ['00', '40', '80', 'c0', 'ff'];
const colors = channels.flatMap((red) =>
	channels.flatMap((green) => channels.map((blue) => `#${red}${green}${blue}`))
);

describe('shades of a profile colour', () => {
	it('keep all text readable on a panel, even over a white stage', () => {
		for (const color of colors) {
			const { accent, panel } = profileShades(color);
			const brightest = mixColors('#ffffff', panel, panelOpacity);
			for (const text of [accent, inkColor, mutedColor]) {
				expect(contrastBetween(text, brightest), `${text} for ${color}`).toBeGreaterThanOrEqual(
					4.5
				);
			}
			expect(contrastBetween(inkOn(color), color)).toBeGreaterThanOrEqual(4.5);
		}
	});
});

describe('what a profile takes', () => {
	function form(fields: Record<string, string>): FormData {
		const data = new FormData();
		for (const [name, value] of Object.entries(fields)) data.set(name, value);
		return data;
	}

	it('keeps a bio as plain text with its line breaks', () => {
		expect(parseBio('  <b>Hi</b>\r\n\r\n\r\n\r\nthere\u0007\u202e ')).toBe('<b>Hi</b>\n\nthere');
		expect(parseBio('😀'.repeat(300))).toHaveLength(600);
		expect(() => parseBio('x'.repeat(301))).toThrow('300 characters');
	});

	it('refuses colours, stages and sabers it does not know, and addresses in their place', () => {
		expect(parseProfile(form({}))).toEqual({
			bio: '',
			color: '',
			stage: '',
			favouriteLevelId: '',
			saber: undefined
		});
		const chosen = { color: '#A0B1C2', stage: 'NiceEnvironment' };
		const saber = { saberSource: 'own', saberId: 'katana' };
		expect(parseProfile(form({ ...chosen, ...saber }))).toMatchObject({
			color: '#a0b1c2',
			stage: 'NiceEnvironment',
			saber: { source: 'own', id: 'katana' }
		});
		const refused: Record<string, string>[] = [
			{ color: 'red' },
			{ color: 'url(https://example.org/x)' },
			{ stage: 'https://example.org/stage.png' },
			{ saberSource: 'published' },
			{ saberSource: 'remote', saberId: 'x' },
			{ saberSource: 'own', saberId: '../x' }
		];
		for (const fields of refused) {
			expect(() => parseProfile(form(fields)), JSON.stringify(fields)).toThrow();
		}
	});
});

describe('who is featured', () => {
	function ratings(ownerId: string, raters: number, rating = 1): OwnerRating[] {
		return Array.from({ length: raters }, (_, index) => ({
			ownerId,
			raterId: `rater${index}`,
			rating
		}));
	}

	it('needs several raters, each counted once however much they rated', () => {
		const oneFriend = Array.from({ length: 50 }, () => ratings('pushed', 1)[0]);
		expect(rankOwners([...oneFriend, ...ratings('two', 2)])).toEqual([]);
		expect(rankOwners(ratings('three', 3))).toEqual(['three']);
	});

	it('puts many good ratings before few, and leaves out the disliked', () => {
		const found = rankOwners([
			...ratings('few', 3),
			...ratings('many', 20),
			...ratings('disliked', 5, -1)
		]);
		expect(found).toEqual(['many', 'few']);
	});
});

describe('cropping a picture', () => {
	const picture = { width: 400, height: 200 };

	it('takes the middle square at first', () => {
		expect(squareOf(picture, wholeCrop(picture))).toEqual({ left: 100, top: 0, length: 200 });
	});

	it('never leaves the picture', () => {
		const pushed = limitedCrop(picture, { zoom: 2, middleX: 1000, middleY: -50 });
		expect(squareOf(picture, pushed)).toEqual({ left: 300, top: 0, length: 100 });
		expect(limitedCrop(picture, { zoom: 0.2, middleX: 200, middleY: 100 }).zoom).toBe(1);
	});
});
