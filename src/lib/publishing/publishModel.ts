/** Sends a saber or shape to the site, which keeps its own version of it and not the file. */
import type { ModelKind } from '#lib/shared/sabers.ts';

export type ModelOutcome = { id: string } | { message: string };

async function refusal(response: Response): Promise<ModelOutcome> {
	try {
		const { message } = (await response.json()) as { message?: string };
		if (message) return { message };
	} catch {
		// An answer from something in between, such as a proxy, holds no message
	}
	return { message: `The site answered with an error (${response.status}).` };
}

/** `details` is the form with the name, the visibility and the statements about the rights. */
export async function publishModel(
	kind: ModelKind,
	file: File,
	details: FormData
): Promise<ModelOutcome> {
	details.set('model', file, 'model.glb');
	const response = await fetch(`/api/${kind}s`, { method: 'POST', body: details });
	if (!response.ok) return refusal(response);
	return (await response.json()) as { id: string };
}
