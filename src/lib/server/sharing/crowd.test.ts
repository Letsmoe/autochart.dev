import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PresentPerson } from '#lib/shared/liveEditing.ts';
import { Crowd, seenByViewers, type Viewer } from './crowd';

const mapper: PresentPerson = {
	client: 'secret-client',
	userId: 'account',
	name: 'Anna',
	color: 2,
	difficultyId: 'd1',
	seconds: 12,
	isPlaying: true,
	selectedIds: ['n1']
};

function newViewer(blocked: string[] = []) {
	const chunks: Uint8Array[] = [];
	const viewer: Viewer = {
		blocked: new Set(blocked),
		write: (chunk) => chunks.push(chunk),
		close: vi.fn()
	};
	return { viewer, chunks };
}

const change = { revision: 1, client: '', sequence: 0, operations: [] };

describe('what viewers know of mappers', () => {
	it('is where they are, and their name only if they agreed', () => {
		const [unnamed] = seenByViewers([mapper], new Set());
		const [named] = seenByViewers([mapper], new Set(['account']));
		expect(unnamed).toMatchObject({ name: 'Mapper', color: 2, seconds: 12, isPlaying: true });
		expect(named.name).toBe('Anna');
		expect(named.client).toBe(unnamed.client);
		const told = JSON.stringify([named, unnamed]);
		for (const secret of ['secret-client', 'account', 'n1']) expect(told).not.toContain(secret);
	});
});

describe('a crowd', () => {
	const tellCount = vi.fn();
	let crowd: Crowd;

	beforeEach(() => {
		vi.useFakeTimers();
		tellCount.mockClear();
		crowd = new Crowd({ people: () => [], tellCount });
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('gets everything of a moment in one chunk, which is the same for all', () => {
		const [one, other] = [newViewer(), newViewer()];
		crowd.enter(one.viewer, []);
		crowd.enter(other.viewer, []);
		vi.runAllTimers();
		const before = one.chunks.length;
		for (let count = 0; count < 20; count += 1) crowd.addChange(change);
		vi.runAllTimers();
		expect(one.chunks).toHaveLength(before + 1);
		expect(one.chunks[before]).toBe(other.chunks[before]);
		expect(new TextDecoder().decode(one.chunks[before]).match(/^data: /gm)).toHaveLength(20);
	});

	it('is counted for the mappers once in a moment', () => {
		const { viewer } = newViewer();
		crowd.enter(viewer, []);
		crowd.enter(newViewer().viewer, []);
		crowd.leave(viewer);
		vi.runAllTimers();
		expect(tellCount.mock.calls).toEqual([[1]]);
	});

	it('does not get the comments of people they blocked', () => {
		const [blocking, other] = [newViewer(['pest']), newViewer()];
		crowd.enter(blocking.viewer, []);
		crowd.enter(other.viewer, []);
		crowd.sendOf('pest', { kind: 'commentGone', id: 'c1' });
		expect(blocking.chunks).toHaveLength(1);
		expect(other.chunks).toHaveLength(2);
	});

	it('is told the reason before it is sent away', () => {
		const { viewer, chunks } = newViewer();
		crowd.enter(viewer, []);
		crowd.end('Over');
		expect(new TextDecoder().decode(chunks.at(-1))).toContain('"message":"Over"');
		expect(viewer.close).toHaveBeenCalledOnce();
	});
});
