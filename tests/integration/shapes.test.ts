/** What sets shapes for light shows apart from sabers, with which they share everything else. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { surql } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import {
	dismissReport,
	listOpenReports,
	listSettledReports,
	reopenReport
} from '#lib/server/moderation/reportQueue.ts';
import { findPublicSaber, listPublicSabers } from '#lib/server/sabers/publicSabers.ts';
import { setSaberModeration } from '#lib/server/sabers/saberDecision.ts';
import { parseSaberConsent, readSaberUpload } from '#lib/server/sabers/saberInput.ts';
import {
	findSaber,
	listListedSabersOf,
	listSabersOfOwner,
	saberRecord,
	type SaberRow
} from '#lib/server/sabers/saberRecords.ts';
import { createSaberReport } from '#lib/server/sabers/saberReports.ts';
import { subjectFromAddress } from '#lib/server/takedowns/forms.ts';
import { readSaber } from '#lib/sabers/format.ts';
import { readGlb } from '#lib/sabers/glb/readGlb.ts';
import { saberLimits } from '#lib/sabers/model.ts';
import { shapeLicence } from '#lib/shared/saberLicence.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';
import { createGlb } from '../support/saberFixture';
import {
	claim,
	claimant,
	createTakedownWorld,
	siteAddress,
	type TakedownWorld
} from '../support/takedownWorld';

let world: TakedownWorld;
let maker: SessionUser;
let stranger: SessionUser;
let admin: SessionUser;

beforeEach(async () => {
	world = await createTakedownWorld();
	maker = await world.createUser('maker');
	stranger = await world.createUser('stranger');
	admin = await world.createUser('admin', 'admin');
});

afterEach(async () => {
	await world.close();
});

const report = { reason: 'spam' as const, details: '', contactAddress: undefined };

function publish(kind: ModelKind = 'shape', owner = maker): Promise<string> {
	return world.sabers.publish(owner, {
		kind,
		details: { title: `A ${kind}`, description: '', visibility: 'public' },
		mesh: readGlb(createGlb(), kind),
		licenceVersion: shapeLicence.version
	});
}

async function model(id: string): Promise<SaberRow> {
	const found = await findSaber(world.surreal, id);
	if (!found) throw new Error('There is no such model');
	return found;
}

async function titlesOf(kind: ModelKind): Promise<string[]> {
	const none = new URLSearchParams();
	const { sabers } = await listPublicSabers(world.surreal, none, siteAddress, kind);
	return sabers.map(({ title }) => title);
}

describe('an upload', () => {
	function form(fields: Record<string, string>, content: Uint8Array): FormData {
		const data = new FormData();
		for (const [name, value] of Object.entries(fields)) data.set(name, value);
		data.set('model', new Blob([content as BlobPart]), 'shape.glb');
		return data;
	}

	it('needs both statements about the rights to the shape', () => {
		const consent = {
			madeOrHoldsRights: 'yes',
			licence: 'yes',
			licenceVersion: shapeLicence.version
		};
		expect(parseSaberConsent(form(consent, createGlb()), 'shape')).toBe(shapeLicence.version);
		const missing = form({ ...consent, licence: '' }, createGlb());
		expect(() => parseSaberConsent(missing, 'shape')).toThrow('the shape');
	});

	it('is checked like a saber, but may have any size and need not take a colour', async () => {
		const wooden = createGlb({ material: 'Wood', height: 20 });
		await expect(readSaberUpload(form({}, wooden), 'shape')).resolves.toBeDefined();
		await expect(readSaberUpload(form({}, wooden), 'saber')).rejects.toMatchObject({ status: 400 });
		const broken = form({}, new Uint8Array([1, 2, 3]));
		await expect(readSaberUpload(broken, 'shape')).rejects.toMatchObject({ status: 400 });
	});

	it('is stored with a mark of its own', async () => {
		const { modelHash, kind } = await model(await publish());
		const stored = (await world.storage.get(modelHash)) as Uint8Array;
		expect(kind).toBe('shape');
		expect(Buffer.from(stored.slice(0, 4)).toString()).toBe('ACSM');
		expect(readSaber(stored, 'shape').indices).toHaveLength(48);
	});

	it('counts apart from the sabers of an account', async () => {
		const { modelHash, modelSize, triangles } = await model(await publish('saber'));
		for (let count = 1; count < saberLimits.sabersPerUser; count += 1) {
			const copy = {
				...{ kind: 'saber', title: 'Copy', description: '', visibility: 'public' },
				...{ modelHash, modelSize, triangles, searchText: '' },
				owner: userRecord(maker.id),
				licenceVersion: shapeLicence.version,
				licenceAcceptedAt: new Date(),
				updatedAt: new Date()
			};
			await world.surreal.query(
				surql`CREATE ${saberRecord(`copy${1000 + count}`)} CONTENT ${copy}`
			);
		}
		await expect(publish('saber')).rejects.toMatchObject({ status: 409 });
		await expect(publish('shape')).resolves.toBeDefined();
	});
});

describe('shapes and sabers', () => {
	it('are listed apart', async () => {
		const shape = await publish('shape');
		const saber = await publish('saber');
		expect(await titlesOf('shape')).toEqual(['A shape']);
		expect(await titlesOf('saber')).toEqual(['A saber']);
		const idsOf = (cards: { id: string }[]) => cards.map(({ id }) => id);
		expect(idsOf(await listSabersOfOwner(world.surreal, maker.id, 'shape'))).toEqual([shape]);
		expect(idsOf(await listListedSabersOf(world.surreal, maker.id, 'saber'))).toEqual([saber]);
	});

	it('are found by the mod only as what they are', async () => {
		const id = await publish();
		expect(await findPublicSaber(world.surreal, id, siteAddress, 'saber')).toBeUndefined();
		const { modelHash } = await model(id);
		expect(await findPublicSaber(world.surreal, id, siteAddress, 'shape')).toMatchObject({
			title: 'A shape',
			modelUrl: `${siteAddress}/api/files/${modelHash}.shape`
		});
	});
});

describe('moderators', () => {
	it('see what a report is about, dismiss it and take it up again', async () => {
		await createSaberReport(world.surreal, await model(await publish()), report, undefined);
		const [open] = await listOpenReports(world.surreal);
		expect(open).toMatchObject({ kind: 'shape', subjectTitle: 'A shape' });
		const decision = { admin, targetId: open.id, note: '' };
		await dismissReport(world.surreal, decision, 'shape');
		const { reports } = await listSettledReports(world.surreal, 0);
		expect(reports).toMatchObject([{ kind: 'shape', outcome: 'dismissed' }]);
		await reopenReport(world.surreal, decision, 'shape');
		expect(await listOpenReports(world.surreal)).toHaveLength(1);
	});

	it('remove a shape, tell its maker and keep the model from coming back', async () => {
		const id = await publish();
		await createSaberReport(world.surreal, await model(id), report, undefined);
		const decision = { admin, targetId: id, note: 'a brand' };
		await setSaberModeration(world.surreal, decision, 'removed');
		await world.takedowns.runJob();
		expect(await listOpenReports(world.surreal)).toEqual([]);
		expect(await titlesOf('shape')).toEqual([]);
		await expect(publish('shape', stranger)).rejects.toMatchObject({ status: 451 });
	});
});

describe('a copyright notice', () => {
	it('is addressed by the page of a shape', () => {
		expect(subjectFromAddress(`${siteAddress}/shapes/abcdefgh12`)).toEqual({
			kind: 'shape',
			id: 'abcdefgh12'
		});
	});

	it('takes a shape down, says so to its maker and clears the right address', async () => {
		const id = await publish();
		const { modelHash } = await model(id);
		await world.report(id, claimant(), 'shape');
		await world.takedowns.runJob();

		expect(await model(id)).toMatchObject({ takenDown: true });
		expect(await titlesOf('shape')).toEqual([]);
		expect(world.purged).toContain(`${siteAddress}/api/files/${modelHash}.shape`);
		const mail = world.mails.find(({ recipient }) => recipient === maker.email);
		expect(mail?.subject).toBe('Your shape was taken down after a copyright notice');
		expect(mail?.text).not.toMatch(/\b(level|saber)\b/);
		expect(await world.takedowns.strikesOf(maker.id)).toHaveLength(1);
		await expect(publish('shape', stranger)).rejects.toMatchObject({ status: 451 });
	});

	it('is refused where the address says something else than the record', async () => {
		const attempt = world.takedowns.submit({
			subjectKind: 'saber',
			levelId: await publish('shape'),
			claimant: claimant(),
			claim
		});
		await expect(attempt).rejects.toMatchObject({ status: 404 });
	});
});
