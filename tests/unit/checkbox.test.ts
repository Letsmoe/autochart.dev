import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Checkbox from '#lib/components/ui/Checkbox.svelte';

describe('Checkbox', () => {
	it('is a real checkbox with the attributes of one', () => {
		const props = { name: 'agrees', value: 'yes', required: true, disabled: true, checked: true };
		const { body } = render(Checkbox, { props });

		for (const attribute of ['type="checkbox"', 'name="agrees"', 'value="yes"']) {
			expect(body).toContain(attribute);
		}
		for (const attribute of ['required', 'disabled', 'checked']) {
			expect(body).toMatch(new RegExp(`<input[^>]* ${attribute}`));
		}
	});
});
