import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import type { LevelRow } from '#lib/server/levels/levelRecords.ts';
import { findOwnCharts } from '#lib/server/levels/ownCharts.ts';
import { viewableLevel } from '#lib/server/levels/viewableLevel.ts';
import type { RequestHandler } from './$types';

function downloadName(level: LevelRow): string {
	const name = level.title.replaceAll(/[^A-Za-z0-9 _-]+/g, '').trim();
	if (!name) return level.id;
	return name;
}

/** `?download` saves the file and counts; the preview and the editor load without it. */
async function downloadHeaders(level: LevelRow, address: string): Promise<Record<string, string>> {
	const { levels, limits } = services();
	if (limits.downloads.allow(`${level.id} ${address}`)) {
		await levels.countDownload(level.id);
	}
	return { 'Content-Disposition': `attachment; filename="${downloadName(level)}.zip"` };
}

function recordDownload({ user }: App.Locals, { id }: LevelRow): void {
	if (!user) return;
	services().activity.record(user.id, 'levelDownloaded', { kind: 'level', id });
}

const uncached = { 'Cache-Control': 'private, no-store' };

export const GET: RequestHandler = ({ locals, params, url }) =>
	answer(async () => {
		const { surreal, storage } = services();
		const charts = await findOwnCharts(surreal, storage, locals.user, params.id);
		if (charts) return fileResponse(charts, 'application/zip', uncached);
		const level = await viewableLevel(locals, params.id);
		let headers: Record<string, string> = {};
		if (url.searchParams.has('download')) {
			headers = await downloadHeaders(level, locals.clientAddress);
			recordDownload(locals, level);
		}
		const content = await storage.get(level.archiveHash);
		return fileResponse(content, 'application/zip', { ...headers, ...uncached });
	});
