import { describe, expect, it } from 'vitest';
import type { Difficulty } from '#lib/level/index.ts';
import { emptyBadge } from '#lib/shared/profiles.ts';
import type { SectionComment } from '#lib/shared/sectionComments.ts';
import { groupsOf, threadsOf, threadsOn, withComment, withoutComment } from './commentThreads';

function comment(id: string, values: Partial<SectionComment> = {}): SectionComment {
	return {
		id,
		parentId: '',
		difficulty: 'Standard/Expert',
		startSeconds: 1,
		endSeconds: 2,
		text: id,
		authorId: 'somebody',
		authorName: 'Somebody',
		authorBadge: emptyBadge,
		isMapper: false,
		isDone: false,
		isHidden: false,
		createdAt: '2030-01-01T00:00:00Z',
		...values
	};
}

function difficulty(name: string): Difficulty {
	return { characteristic: 'Standard', name } as Difficulty;
}

const later = comment('later', { startSeconds: 9 });
const sooner = comment('sooner', { startSeconds: 3 });
const second = comment('second', { parentId: 'later', createdAt: '2030-01-03T00:00:00Z' });
const first = comment('first', { parentId: 'later', createdAt: '2030-01-02T00:00:00Z' });

describe('threads', () => {
	it('are in the order of the song, their answers in the order of time', () => {
		const threads = threadsOf([second, later, first, sooner]);
		expect(threads.map((thread) => thread.first.id)).toEqual(['sooner', 'later']);
		expect(threads[1].answers.map(({ id }) => id)).toEqual(['first', 'second']);
	});

	it('leave out answers to what is not there', () => {
		expect(threadsOf([first])).toEqual([]);
	});

	it('take over changes and lose their answers with the comment', () => {
		const changed = withComment([later, first], { ...later, isDone: true });
		expect(threadsOf(changed)[0]).toMatchObject({ first: { isDone: true }, answers: [first] });
		expect(withoutComment(changed, 'later')).toEqual([]);
	});

	it('are listed by difficulty, the shown one first and deleted ones last', () => {
		const threads = threadsOf([
			comment('a', { difficulty: 'Standard/Easy' }),
			comment('b', { difficulty: 'Standard/Hard' }),
			comment('c')
		]);
		const [easy, expert] = [difficulty('Easy'), difficulty('Expert')];
		const groups = groupsOf(threads, [easy, expert], expert);
		expect(groups.map(({ difficulty: key, exists }) => [key, exists])).toEqual([
			['Standard/Expert', true],
			['Standard/Easy', true],
			['Standard/Hard', false]
		]);
		expect(threadsOn(expert, threads).map((thread) => thread.first.id)).toEqual(['c']);
	});
});
