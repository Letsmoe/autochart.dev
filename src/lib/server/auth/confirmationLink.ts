/** Where the links in confirmation mails lead. */

const confirmedPage = '/email-confirmed';

/**
 * Has the link end on the page that says the address is confirmed. A sign-in that asks for the mail names the
 * page the visitor wanted instead; that one is offered next.
 */
export function confirmationLink(link: string): string {
	const url = new URL(link);
	const wanted = url.searchParams.get('callbackURL') || '/';
	if (wanted.startsWith(confirmedPage)) return link;

	let destination = confirmedPage;
	if (wanted !== '/') destination += `?next=${encodeURIComponent(wanted)}`;
	url.searchParams.set('callbackURL', destination);
	return url.href;
}
