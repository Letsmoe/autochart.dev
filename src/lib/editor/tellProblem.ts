import { showToast } from '#lib/components/ui/index.ts';

/** Shows why an action was not possible, which actions of the editor return if there is a reason. */
export function tellProblem(problem: string | void): void {
	if (problem) {
		showToast(problem, 'info');
	}
}
