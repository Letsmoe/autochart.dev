/** The text of a field; empty when it is missing or a file. */
export function formText(form: FormData, name: string): string {
	const value = form.get(name);
	if (typeof value !== 'string') return '';
	return value;
}
