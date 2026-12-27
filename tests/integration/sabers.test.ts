import { surql } from 'surrealdb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countOpenWork } from '#lib/server/admin/overview.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { removeOldRecords } from '#lib/server/retention.ts';
import { setSaberModeration } from '#lib/server/sabers/saberDecision.ts';
import {
	parseSaberConsent,
	parseSaberDetails,
	readSaberUpload,
	type SaberDetails
} from '#lib/server/sabers/saberInput.ts';
import { findPublicSaber, listPublicSabers } from '#lib/server/sabers/publicSabers.ts';
import {
	canViewSaber,
	findSaber,
	sabersPublishing,
	saberRecord,
	type SaberRow
} from '#lib/server/sabers/saberRecords.ts';
import {
	dismissReport,
	listOpenReports,
	listSettledReports,
	reopenReport
} from '#lib/server/moderation/reportQueue.ts';
import { createSaberReport } from '#lib/server/sabers/saberReports.ts';
import { hashContent } from '#lib/server/storage/blobStorage.ts';
import { subjectFromAddress } from '#lib/server/takedowns/forms.ts';
import { readSaber } from '#lib/sabers/format.ts';
import { readGlb } from '#lib/sabers/glb/readGlb.ts';
import { saberLimits } from '#lib/sabers/model.ts';
import { saberLicence } from '#lib/shared/saberLicence.ts';
import { createGlb } from '../support/saberFixture';
import {
	claim,
	claimant,
	counterNotice,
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

function details(changes: Partial<SaberDetails> = {}): SaberDetails {
	return { title: 'Comet', description: '', visibility: 'public', ...changes };
}

/** Sabers of different heights are different files. */
function publish(owner = maker, changes: Partial<SaberDetails> = {}, height = 1): Promise<string> {
	return world.sabers.publish(owner, {
		details: details(changes),
		mesh: readGlb(createGlb({ height })),
		licenceVersion: saberLicence.version
	});
}

async function saber(id: string): Promise<SaberRow> {
	const found = await findSaber(world.surreal, id);
	if (!found) throw new Error('There is no such saber');
	return found;
}

function list(query = '') {
	return listPublicSabers(world.surreal, new URLSearchParams(query), siteAddress);
}

function moderate(id: string, state: 'visible' | 'hidden' | 'removed') {
	return setSaberModeration(world.surreal, { admin, targetId: id, note: 'a brand' }, state);
}

describe('an upload', () => {
	function form(fields: Record<string, string>, model = createGlb()): FormData {
		const data = new FormData();
		for (const [name, value] of Object.entries(fields)) data.set(name, value);
		data.set('model', new Blob([model as BlobPart]), 'saber.glb');
		return data;
	}

	const consent = {
		madeOrHoldsRights: 'yes',
		licence: 'yes',
		licenceVersion: saberLicence.version
	};

	it('needs both statements about the rights, in their newest words', () => {
		expect(parseSaberConsent(form(consent))).toBe(saberLicence.version);
		for (const missing of ['madeOrHoldsRights', 'licence']) {
			expect(() => parseSaberConsent(form({ ...consent, [missing]: '' }))).toThrow('Confirm');
		}
		const outdated = form({ ...consent, licenceVersion: '2020-01-01' });
		expect(() => parseSaberConsent(outdated)).toThrow('have changed');
	});

	it('needs a name and a known visibility', () => {
		const fields = { title: ' Comet ', description: 'a\r\nb', visibility: 'draft' };
		expect(parseSaberDetails(form(fields))).toEqual({
			title: 'Comet',
			description: 'a\nb',
			visibility: 'draft'
		});
		for (const wrong of [
			{ title: ' ' },
			{ title: 'x'.repeat(saberLimits.titleLength + 1) },
			{ description: 'x'.repeat(saberLimits.descriptionLength + 1) },
			{ visibility: 'secret' }
		]) {
			expect(() => parseSaberDetails(form({ ...fields, ...wrong }))).toThrow();
		}
	});

	it('is refused if it is no saber, with a message', async () => {
		const outside = createGlb({
			change: (json) => (json.buffers = [{ byteLength: 4, uri: 'https://example.org/x' }])
		});
		for (const model of [new Uint8Array([1, 2, 3]), outside, new Uint8Array(0)]) {
			await expect(readSaberUpload(form({}, model))).rejects.toMatchObject({ status: 400 });
		}
		const large = new Uint8Array(saberLimits.uploadBytes + 1);
		await expect(readSaberUpload(form({}, large))).rejects.toMatchObject({ status: 413 });
		await expect(readSaberUpload(new FormData())).rejects.toMatchObject({ status: 400 });
	});

	it('is stored in our own format, without the file and what it said about its maker', async () => {
		const upload = createGlb();
		const mesh = await readSaberUpload(form({}, upload));
		const id = await world.sabers.publish(maker, {
			details: details(),
			mesh,
			licenceVersion: saberLicence.version
		});
		const { modelHash, modelSize, triangles } = await saber(id);
		const stored = await world.storage.get(modelHash);

		expect(Buffer.from(stored || []).toString('latin1')).toMatch(/^ACSB/);
		expect(Buffer.from(stored || []).toString('latin1')).not.toContain('the PC of a person');
		expect(stored).toHaveLength(modelSize);
		expect(readSaber(stored as Uint8Array).indices).toHaveLength(triangles * 3);
		expect(await world.storage.get(hashContent(upload))).toBeUndefined();
	});

	it('keeps which words its maker agreed to, and when', async () => {
		const id = await publish();
		const proof = await queryFirst<{ licenceVersion: string; licenceAcceptedAt: unknown }>(
			world.surreal,
			surql`SELECT licenceVersion, licenceAcceptedAt FROM ${saberRecord(id)}`
		);

		expect(proof?.licenceVersion).toBe(saberLicence.version);
		expect(Math.abs(Date.now() - Date.parse(String(proof?.licenceAcceptedAt)))).toBeLessThan(
			60_000
		);
	});

	it('is one of a limited number for an account', async () => {
		const template = await saber(await publish());
		for (let count = 1; count < saberLimits.sabersPerUser; count += 1) {
			const { modelHash, modelSize, triangles } = template;
			const copy = {
				...details(),
				owner: userRecord(maker.id),
				...{ modelHash, modelSize, triangles },
				licenceVersion: saberLicence.version,
				licenceAcceptedAt: new Date(),
				searchText: '',
				updatedAt: new Date()
			};
			await world.surreal.query(
				surql`CREATE ${saberRecord(`copy${1000 + count}`)} CONTENT ${copy}`
			);
		}
		await expect(publish()).rejects.toMatchObject({ status: 409 });
		await expect(publish(stranger)).resolves.toBeDefined();
	});
});

describe('a saber', () => {
	it('is seen by whom its visibility says', async () => {
		const draft = await saber(await publish(maker, { visibility: 'draft' }));
		const unlisted = await saber(await publish(maker, { visibility: 'unlisted' }, 1.1));

		expect(canViewSaber(draft, maker)).toBe(true);
		expect(canViewSaber(draft, admin)).toBe(true);
		expect(canViewSaber(draft, stranger)).toBe(false);
		expect(canViewSaber(draft, undefined)).toBe(false);
		expect(canViewSaber(unlisted, undefined)).toBe(true);
		expect((await list()).sabers).toEqual([]);
		expect(await sabersPublishing(world.surreal, draft.modelHash)).toEqual([]);
		expect(await sabersPublishing(world.surreal, unlisted.modelHash)).toEqual([unlisted.id]);
		expect(await findPublicSaber(world.surreal, draft.id, siteAddress)).toBeUndefined();
	});

	it('is changed and deleted by its maker alone', async () => {
		const id = await publish();
		for (const user of [stranger, admin]) {
			await expect(world.sabers.changeDetails(user, id, details())).rejects.toMatchObject({
				status: 404
			});
			await expect(world.sabers.delete(user, id)).rejects.toMatchObject({ status: 404 });
		}
		await world.sabers.changeDetails(maker, id, details({ title: 'Meteor' }));
		expect((await list('query=meteor')).sabers.map(({ title }) => title)).toEqual(['Meteor']);

		const { modelHash } = await saber(id);
		await world.sabers.delete(maker, id);
		expect(await findSaber(world.surreal, id)).toBeUndefined();
		expect(await world.storage.get(modelHash)).toBeUndefined();
	});

	it('leaves the file to another saber with the same one', async () => {
		const first = await publish();
		const second = await publish(stranger);
		const { modelHash } = await saber(first);
		expect((await saber(second)).modelHash).toBe(modelHash);

		await world.sabers.delete(maker, first);
		expect(await world.storage.get(modelHash)).toBeDefined();
		await world.sabers.purgeFiles(second);
		expect(await world.storage.get(modelHash)).toBeUndefined();
		expect(await saber(second)).toMatchObject({ filesPurged: true });
	});

	it('goes with the account, and reports lose the name on them', async () => {
		const own = await publish();
		const other = await saber(await publish(stranger, {}, 1.2));
		const report = { reason: 'spam' as const, details: '', contactAddress: 'maker@example.org' };
		await createSaberReport(world.surreal, other, report, maker.id);

		await world.sabers.removeUserContent(maker.id);

		expect(await findSaber(world.surreal, own)).toBeUndefined();
		const [left] = await listOpenReports(world.surreal);
		expect(left).toMatchObject({ contactAddress: undefined, reporterName: undefined });
	});
});

describe('moderators', () => {
	it('see reports, dismiss them, and settle them by a decision', async () => {
		const id = await publish();
		const reported = await saber(id);
		const report = { reason: 'offensive' as const, details: 'Look', contactAddress: undefined };
		await createSaberReport(world.surreal, reported, report, undefined);
		await createSaberReport(world.surreal, reported, report, stranger.id);
		expect(await countOpenWork(world.surreal)).toMatchObject({ reports: 2 });

		const [first] = await listOpenReports(world.surreal);
		expect(first).toMatchObject({ subjectId: id, subjectTitle: 'Comet', details: 'Look' });
		await dismissReport(world.surreal, { admin, targetId: first.id, note: '' }, 'saber');
		expect(await listOpenReports(world.surreal)).toHaveLength(1);

		await moderate(id, 'hidden');
		expect(await listOpenReports(world.surreal)).toEqual([]);
		expect((await list()).sabers).toEqual([]);
		expect(canViewSaber(await saber(id), maker)).toBe(true);
		expect(canViewSaber(await saber(id), stranger)).toBe(false);
		await moderate(id, 'visible');
		expect((await list()).sabers).toHaveLength(1);
	});

	it('look up settled reports and reopen them', async () => {
		const id = await publish();
		const report = { reason: 'broken' as const, details: 'Look', contactAddress: undefined };
		await createSaberReport(world.surreal, await saber(id), report, stranger.id);
		const [{ id: targetId }] = await listOpenReports(world.surreal);
		const decision = { admin, targetId, note: '' };
		await dismissReport(world.surreal, decision, 'saber');

		const history = await listSettledReports(world.surreal, 0);
		expect(history.hasMore).toBe(false);
		expect(history.reports).toMatchObject([
			{ id: targetId, outcome: 'dismissed', decidedBy: 'admin', reporterName: 'stranger' }
		]);
		await expect(dismissReport(world.surreal, decision, 'saber')).rejects.toMatchObject({
			status: 409
		});

		await reopenReport(world.surreal, decision, 'saber');
		expect(await listSettledReports(world.surreal, 0)).toMatchObject({ reports: [] });
		const [reopened] = await listOpenReports(world.surreal);
		expect(reopened.id).toBe(targetId);
		expect(reopened.outcome).toBeUndefined();
		expect(reopened.resolvedAt).toBeUndefined();
		await expect(reopenReport(world.surreal, decision, 'saber')).rejects.toMatchObject({
			status: 409
		});

		await moderate(id, 'hidden');
		await world.sabers.delete(maker, id);
		const [settled] = (await listSettledReports(world.surreal, 0)).reports;
		expect(settled.outcome).toBe('hidden');
		expect(settled.subjectState).toBeUndefined();
	});

	it('keep a removed model from coming back', async () => {
		const id = await publish();
		await moderate(id, 'removed');

		expect(canViewSaber(await saber(id), maker)).toBe(false);
		await expect(world.sabers.delete(maker, id)).rejects.toMatchObject({ status: 403 });
		const change = world.sabers.changeDetails(maker, id, details());
		await expect(change).rejects.toMatchObject({ status: 403 });
		await expect(publish(stranger)).rejects.toMatchObject({ status: 451 });
		await expect(publish(stranger, {}, 1.2)).resolves.toBeDefined();
	});
});

describe('a copyright notice', () => {
	const sender = 'holder@example.org';

	it('is addressed by the page of a level or a saber', () => {
		expect(subjectFromAddress(`${siteAddress}/sabers/abcdefgh12`)).toEqual({
			kind: 'saber',
			id: 'abcdefgh12'
		});
		expect(subjectFromAddress('/levels/abcdefgh12?x=1').kind).toBe('level');
		expect(() => subjectFromAddress(`${siteAddress}/sabers/classic`)).toThrow('address');
	});

	it('takes a saber down, warns its maker and refuses the same model', async () => {
		const id = await publish();
		const { modelHash } = await saber(id);
		await world.report(id, claimant(), 'saber');
		await world.takedowns.runJob();

		expect(await saber(id)).toMatchObject({ takenDown: true });
		expect((await list()).sabers).toEqual([]);
		expect(world.purged).toContain(`${siteAddress}/api/files/${modelHash}.saber`);
		const mail = world.mails.find(({ recipient }) => recipient === maker.email);
		expect(mail?.subject).toBe('Your saber was taken down after a copyright notice');
		expect(mail?.text).toContain('Uploads of the same model');
		expect(mail?.text).not.toMatch(/\blevel\b/);
		expect(await world.takedowns.strikesOf(maker.id)).toHaveLength(1);
		await expect(publish(stranger)).rejects.toMatchObject({ status: 451 });
		const change = world.sabers.changeDetails(maker, id, details());
		await expect(change).rejects.toMatchObject({ status: 403 });
	});

	it('still refuses the model after the saber is deleted', async () => {
		const id = await publish();
		await world.report(id, claimant(), 'saber');
		await world.sabers.delete(maker, id);
		await expect(publish()).rejects.toMatchObject({ status: 451 });
	});

	it('gives the saber back after an unanswered counter-notice', async () => {
		const id = await publish();
		const noticeId = await world.report(id, claimant(), 'saber');
		await world.takedowns.counter(await world.mailedToken(maker.email, 'uploader'), counterNotice);
		world.setTime('2030-01-28T12:00:00Z');
		await world.takedowns.runJob();

		expect(await saber(id)).toMatchObject({ takenDown: false });
		expect(await world.notice(noticeId)).toMatchObject({ status: 'restored' });
		const subjects = world.mails.map(({ subject }) => subject);
		expect(subjects).toContain('The saber is restored');
	});

	it('deletes the file once it is final', async () => {
		const id = await publish();
		const { modelHash } = await saber(id);
		await world.report(id, claimant(), 'saber');
		world.setTime('2030-08-01T12:00:00Z');
		await world.takedowns.runJob();

		expect(await world.storage.get(modelHash)).toBeUndefined();
		expect(await saber(id)).toMatchObject({ filesPurged: true, takenDown: true });
	});

	it('is refused for what is no published saber', async () => {
		const draft = await publish(maker, { visibility: 'draft' });
		const level = await world.publish(maker);
		for (const levelId of [draft, level, 'nothinghere']) {
			const attempt = world.takedowns.submit({
				subjectKind: 'saber',
				levelId,
				claimant: claimant(sender),
				claim
			});
			await expect(attempt).rejects.toMatchObject({ status: 404 });
		}
	});
});

describe('the sabers of a suspended account', () => {
	it('go offline and leave Cloudflare', async () => {
		const id = await publish();
		const { modelHash } = await saber(id);
		await world.takedowns.suspend({ admin, targetId: maker.id, note: 'Spam' });
		await world.takedowns.runJob();

		expect((await list()).sabers).toEqual([]);
		expect(await findPublicSaber(world.surreal, id, siteAddress)).toBeUndefined();
		expect(await sabersPublishing(world.surreal, modelHash)).toEqual([]);
		expect(world.purged).toEqual([`${siteAddress}/api/files/${modelHash}.saber`]);
	});
});

describe('old reports about sabers', () => {
	it('go three years after they were settled', async () => {
		const id = await publish();
		const old = new Date('2027-01-07T11:59:59Z');
		const report = { saber: saberRecord(id), saberTitle: 'Comet', reason: 'spam', details: '' };
		const settled = { ...report, status: 'resolved', resolvedAt: old, createdAt: old };
		await world.surreal.query(surql`CREATE saberReport CONTENT ${settled}`);
		await world.surreal.query(
			surql`CREATE saberReport CONTENT ${{ ...report, createdAt: old, status: 'open' }}`
		);

		await removeOldRecords(world.surreal, new Date('2030-01-07T12:00:00Z'), 3);

		const left = await queryRows<{ status: string }>(
			world.surreal,
			surql`SELECT status FROM saberReport`
		);
		expect(left).toEqual([{ status: 'open' }]);
	});
});

describe('the API for the mod', () => {
	it('keeps the shape of a saber', async () => {
		const id = await publish(maker, { description: 'Fast' });
		await world.sabers.countDownload(id);
		const { modelHash, modelSize } = await saber(id);

		expect(await findPublicSaber(world.surreal, id, siteAddress)).toEqual({
			id,
			title: 'Comet',
			description: 'Fast',
			maker: 'maker',
			downloads: 1,
			publishedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/) as string,
			modelUrl: `${siteAddress}/api/files/${modelHash}.saber`,
			modelBytes: modelSize,
			modelSha256: modelHash
		});
	});

	it('searches, sorts and turns pages', async () => {
		const popular = await publish(maker, { title: 'Popular one' });
		await world.sabers.countDownload(popular);
		for (let count = 1; count <= 20; count += 1) {
			await publish(maker, { title: `Star ${count}` });
		}
		const first = await list();
		expect(first.sabers).toHaveLength(20);
		expect(first.hasMore).toBe(true);
		expect(first.sabers[0].title).toBe('Star 20');
		const second = await list('page=1');
		expect(second).toMatchObject({ sabers: [{ title: 'Popular one' }], hasMore: false });
		expect((await list('sort=downloads')).sabers[0].id).toBe(popular);
		expect((await list('query=popular&page=-3&sort=odd')).sabers).toHaveLength(1);
	});
});
