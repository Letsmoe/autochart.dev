export interface CloudflareSettings {
	apiToken: string;
	zoneId: string;
}

export interface Purger {
	/** Removes addresses from Cloudflare's cache. */
	purge(urls: string[]): Promise<void>;
}

/** Cloudflare takes this many addresses at once. */
const batchSize = 30;

export function createPurger(
	settings: CloudflareSettings | undefined,
	request: typeof fetch = fetch
): Purger {
	async function purgeBatch(cloudflare: CloudflareSettings, files: string[]) {
		const address = `https://api.cloudflare.com/client/v4/zones/${cloudflare.zoneId}/purge_cache`;
		const response = await request(address, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${cloudflare.apiToken}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({ files })
		});
		if (!response.ok) throw new Error(`Cloudflare answered the purge with ${response.status}`);
	}
	return {
		async purge(urls) {
			// Without a token nothing is kept for long, see `cacheHeaders`
			if (!settings) return;
			for (let start = 0; start < urls.length; start += batchSize) {
				await purgeBatch(settings, urls.slice(start, start + batchSize));
			}
		}
	};
}
