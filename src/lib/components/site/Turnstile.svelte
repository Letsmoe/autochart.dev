<!-- @component Cloudflare Turnstile's bot check, for forms when a site key is configured. -->
<script lang="ts">
	interface TurnstileApi {
		render(
			element: HTMLElement,
			options: { sitekey: string; theme: string; callback?: (token: string) => void }
		): string;
		remove(widgetId: string): void;
	}

	interface Props {
		siteKey: string;
		onToken?: (token: string) => void;
	}

	let { siteKey, onToken }: Props = $props();

	const scriptUrl = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

	function turnstileApi(): TurnstileApi | undefined {
		return (window as unknown as { turnstile?: TurnstileApi }).turnstile;
	}

	function loadScript(): Promise<void> {
		if (turnstileApi()) return Promise.resolve();
		return new Promise((resolve, reject) => {
			const script = document.createElement('script');
			script.src = scriptUrl;
			script.onload = () => resolve();
			script.onerror = reject;
			document.head.append(script);
		});
	}

	/** The widget adds a `cf-turnstile-response` field to the surrounding form. */
	function widget(element: HTMLElement) {
		let widgetId: string | undefined;
		let removed = false;
		function render() {
			if (removed) return;
			widgetId = turnstileApi()?.render(element, {
				sitekey: siteKey,
				theme: 'dark',
				callback: onToken
			});
		}
		loadScript().then(render, (error: unknown) => console.error('Turnstile did not load', error));
		return () => {
			removed = true;
			if (widgetId) turnstileApi()?.remove(widgetId);
		};
	}
</script>

<div {@attach widget}></div>
