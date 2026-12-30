import { RequestError } from './requestError';

const announcementMilliseconds = 5 * 60_000;
const maxAnnouncementWaitMilliseconds = 10_000;

const versionPattern = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const packageNames = ['AutoChart.qmod', 'AutoChart-PC.zip'];

/** Where the mod's releases are published. */
export const modReleasesAddress = 'https://github.com/Letsmoe/AutoChart/releases';

export interface ModReleases {
	/** The signed text about the newest release; undefined if that release has none. */
	announcement(): Promise<string | undefined>;
	/** A release's file, passed on while it arrives. */
	package(version: string, name: string): Promise<Response>;
}

function unavailable(): never {
	throw new RequestError(502, 'The update cannot be fetched right now.');
}

async function fetchFile(address: string, signal?: AbortSignal): Promise<Response | undefined> {
	const response = await fetch(address, { signal }).catch(unavailable);
	if (response.status === 404) return undefined;
	if (!response.ok) unavailable();
	return response;
}

/** The installed mods ask here, so that their players' addresses do not reach the host of the releases. */
export function createModReleases(releasesAddress = modReleasesAddress): ModReleases {
	let known: { text: string | undefined; askedAt: number } | undefined;

	async function fetchAnnouncement(): Promise<string | undefined> {
		const signal = AbortSignal.timeout(maxAnnouncementWaitMilliseconds);
		const file = await fetchFile(`${releasesAddress}/latest/download/update.txt`, signal);
		return file?.text().catch(unavailable);
	}

	return {
		async announcement() {
			if (known && Date.now() - known.askedAt < announcementMilliseconds) return known.text;
			known = { text: await fetchAnnouncement(), askedAt: Date.now() };
			return known.text;
		},

		async package(version, name) {
			if (!versionPattern.test(version) || !packageNames.includes(name)) {
				throw new RequestError(404, 'There is no such file.');
			}
			const file = await fetchFile(`${releasesAddress}/download/v${version}/${name}`);
			if (!file) throw new RequestError(404, 'There is no such file.');
			return file;
		}
	};
}
