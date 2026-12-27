# Architecture

A website for Beat Saber levels made by the community. Anyone can drop in a song, get a level generated in
their browser, edit it in 3D, and publish it. Players browse, preview and download levels.

## Ground rules

- **Stack:** SvelteKit with `adapter-node`, Svelte 5 runes, TypeScript, Tailwind, Bun as package manager, SurrealDB, Better Auth, three.js.
- **Address:** `https://autochart.dev`, configured by `ORIGIN` and never written into the code.
- **Hosting:** one server running Docker Compose (app and SurrealDB), behind Cloudflare, with uploaded files in a Cloudflare R2 bucket. Consequences:
  - The bucket is private. The app reads each file and hands it out, so access rules, takedowns and download counts apply to every one. `src/lib/server/storage/` holds this; development and tests use a folder.
  - A file is deleted before the record that names it, so a deletion that failed can be repeated.
  - Requests through Cloudflare are limited to 100 MB on its smaller plans. A published level is limited to 40 MB, 200 MB unpacked.
  - The visitor's address is `CF-Connecting-IP`, trusted only when the request came through Cloudflare. The server's port must not be reachable around it.
  - Published files never change under their address (the address holds a content hash) and are cached for a day. A database event purges them from Cloudflare when a level stops being public. Pages with a session are never cached.
- **Generation runs in the visitor's browser.** The server never charts songs, and a song only leaves the visitor's PC when they publish its level.
- **Songs are recognised.** The server keeps a fingerprint of every published song and refuses songs under a copyright notice or a block. See "Songs".
- **Nothing from the game is in this repository or on the server.** Stages are the site's own models. See "Stages".
- Uploaded files are untrusted: levels are unpacked with limits on size and number of files, paths are checked, JSON is validated, and files are served from the site with a fixed content type and `nosniff`.

## Parts

| Path                                                                                                                                                       | Part                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `src/routes/(site)/`, `src/routes/api/`, `src/lib/server/`, `src/hooks.server.ts`, `src/lib/components/site/`, `compose.yaml`, `Dockerfile`, `.github/`    | Platform: accounts, mails, levels, moderation, deployment    |
| `src/routes/editor/`, `src/lib/level/`, `src/lib/generation/`, `src/lib/preview/`, `src/lib/publishing/`, `src/lib/editor/`, `wasm/`, `static/generation/` | Editor: level format, generation, 3D preview, songs, editing |
| `src/lib/components/ui/`, `src/lib/menu/`, `src/lib/slicing/`, `src/routes/layout.css`                                                                     | Shared look, owned by the platform part                      |

`$lib`-style imports use `#lib/...`.

## Contract between the parts

**A level is a zip** as Beat Saber and BeatSaver use it: `Info.dat`, difficulty files, song (`song.egg`, Ogg Vorbis), cover (JPEG or PNG). It may hold nothing else. The cover may be missing; the song only while a level is edited, not when it is published.

`src/lib/level/` (editor part) runs in the browser and on the server and has no DOM or Node dependencies:

```ts
interface LevelSummary {
	songName: string;
	songAuthorName: string;
	levelAuthorName: string;
	beatsPerMinute: number;
	durationSeconds: number;
	environmentName: string;
	difficulties: {
		characteristic: string;
		name: string;
		notes: number;
		bombs: number;
		walls: number;
		arcs: number;
		chains: number;
		lightEvents: number;
		notesPerSecond: number;
	}[];
}
class LevelError extends Error {} // its message is shown to the visitor
function readLevel(archive: Uint8Array): Promise<Level>; // throws LevelError
function writeLevel(level: Level): Promise<Uint8Array>;
function summarizeLevel(level: Level): LevelSummary;
```

`src/lib/preview/LevelPreview.svelte` (editor part): `<LevelPreview source={level or address} difficulty={name} />`, a player with its own controls that fills its parent. Shown on level pages, beside the song list and while publishing.

`POST /api/levels` (platform part): multipart with `archive` (the zip), `mayShare` (`yes`, the statement that the uploader may share it), `title`, `description`, `tags` (repeated),
`visibility` (`draft`, `unlisted`, `public`), `songLicence` (an id of `src/lib/shared/songLicences.ts`) and `songSource` (a web address, needed for songs under a public licence); answers `201 { id }`. `PUT /api/levels/<id>` replaces a level with a new version. Errors answer
`{ message }` with a fitting status. Both need a signed-in visitor with a confirmed mail address.

`GET /api/levels/<id>/archive` answers with the zip; for the maker of a taken down level, without song and cover. `GET /api/songs/<hash>` answers `{ blocked }` for the SHA-256 of a song file without its tags. `PUT /api/levels/<id>/rating` takes `{ rating: 1 | -1 | 0 }`. `/editor?level=<id>` opens a published level, `/editor?draft=<id>` one in progress, `/editor` starts empty. `/publish?draft=<id>` publishes a level in progress, `/publish?level=<id>` gives an own level a new version.

`GET /api/levels-in-progress` answers `{ accountId, levels }`, for a visitor without an account an empty id and no levels. `GET`, `PUT` and `DELETE /api/levels-in-progress/<id>` are for the owner; `PUT` is multipart with `content` (the zip without its song), `cover`, `publishedId` and `basedOn`. `GET` and `PUT /api/levels-in-progress/<id>/song` have the song file as their body. See "Levels in progress".

`GET /api/levels/<id>/comments?skip=` answers `{ comments, hasMore }`, newest first. `POST` with `{ text }` adds one and answers with it; `DELETE /api/levels/<id>/comments/<comment>` is for its author and moderators. Comments are plain text.

`GET /api/editor-settings` answers `{ signedIn, hotkeys }`, `PUT` takes `{ hotkeys }`: the keys an account chose, by the id of the action. Only choices that differ from the defaults are kept. The server checks their form, not whether an action exists.

### API for the mod

AutoChart's Community tab uses these without an account. They are public, answer JSON, and stay compatible: fields are added, never changed or removed.

- `GET /api/v1/levels?query=&difficulty=&sort=new|rating|downloads|recommended&page=0` answers `{ levels: PublicLevel[], hasMore: boolean }`, 20 a page. Recommended is the rating score with a boost for levels without the label “AI Generated” and one for new levels, see `src/lib/server/levels/recommendation.ts`; the start page and the browse page begin with it.
- `GET /api/v1/levels/<id>` answers a `PublicLevel`, or `404` for levels that are hidden or gone.

```ts
interface PublicLevel {
	id: string;
	version: number;
	title: string;
	songName: string;
	songAuthorName: string;
	songLicence: string; // of a public licence, such as "CC BY 4.0"; the mod has to show it, or empty
	songLicenceUrl: string; // the text of that licence, or empty
	songSourceUrl: string; // where the song is from, may be empty
	mapper: string;
	aiGenerated: boolean; // the mod should show it, see "The label for generated levels"
	durationSeconds: number;
	difficulties: { characteristic: string; name: string; notes: number; notesPerSecond: number }[];
	upvotes: number;
	downvotes: number;
	downloads: number;
	publishedAt: string; // ISO 8601
	coverUrl: string; // absolute; a small square JPEG, empty without a cover
	archiveUrl: string; // absolute; the zip with the song, whose content never changes under this address
	archiveBytes: number;
	archiveSha256: string;
}
```

- `GET /api/v1/sabers?query=&sort=new|downloads&page=0` answers `{ sabers: PublicSaber[], hasMore: boolean }`, 20 a page, and `GET /api/v1/sabers/<id>` a `PublicSaber` or `404`. The type and the file format are in `sabers.md`.
- `GET /api/v1/shapes` and `GET /api/v1/shapes/<id>` do the same for shapes for light shows, with `shapes` instead of `sabers`.

### API for linked headsets

Signing in is optional in the mod. A linked headset sends `Authorization: Bearer <token>`; `401` means it was unlinked.

- `POST /api/v1/headset-links` answers `201 { code, secret, page, expiresInSeconds, pollSeconds }`. The mod shows `code` and `page`, and keeps `secret` to itself.
- `POST /api/v1/headset-links/claim` with `{ secret }` answers `202 {}` until somebody entered the code, then once `200 { token, accountName }`, and `410` when the code has expired.
- `GET /api/v1/headset` answers `{ accountName, songs: { id, name, extension, bytes, sha256 }[] }`.
- `GET /api/v1/headset/songs/<id>` answers with the song file, `451` if it is blocked.
- `POST /api/v1/headset/songs?name=` takes a song file as its body.
- `GET /api/v1/headset/levels` answers `{ accountId, levels: { id, revision, songName, songAuthorName, hasSong }[] }`: the account's levels in progress.
- `GET /api/v1/headset/levels/<id>` answers with the zip of the level with its song, `404` without one in the account, `451` if it is blocked.
- `POST /api/v1/headset/levels/<id>?basedOn=<revision>` takes such a zip as its body, at most 40 MB, and answers `{ revision }`. `basedOn` is 0 for a new level, whose id the headset makes up (32 hexadecimal digits). `409` means the level was changed somewhere else; an upload that the account has already is answered with its revision.
- `POST /api/v1/headset/levels/<id>/merged` with `{ revision, into }` removes a level whose difficulties are all in the level `into`. `409` if it was changed since that revision, is linked to a published level or holds something else.
- `GET /api/v1/headset/ranking`, `POST /api/v1/headset/plays/tickets` and `POST /api/v1/headset/plays` are for sending results, `GET /api/v1/levels/<id>/leaderboard` for showing them. See `rankings.md`.
- `POST /api/v1/headset/published` publishes a level and answers `201 { id }`. It takes the form of `POST /api/levels` with the site as `Origin`, and is for scripts of accounts for which an admin switched on “Bulk uploads” (`levels/bulkUploads.ts`); others get `403`.
- `POST /api/v1/headset/unlink` ends the link.

The page `/headset` uses `POST /api/headset-songs?name=` and `DELETE /api/headset-songs/<id>`.

## Headsets

`src/lib/server/headsets/` links headsets to accounts and keeps the songs that go to them. The headset shows a short code, its owner enters it on `/headset`, and the headset then fetches its token with the secret only it knows. The database holds hashes of secrets and tokens. A headset can only list, fetch and add songs and levels in progress of its account (`headsetLevels.ts`, see "Levels in progress") and unlink itself; only that of an account with bulk uploads can publish. It cannot delete songs, and of the levels only those it has made a part of another one: a headset generates one difficulty at a time and saves those of a song as one level.

The song files share the storage with those of levels in progress (`songs/accountSongFiles.ts`): a file goes when neither a level in progress nor a song for headsets refers to it. Songs that a notice or a moderator stands against are not taken and not handed out.

## Light elements

`src/lib/elements/` holds the light shows of a level, one for each difficulty: the elements and groups with their cues, how they are stored in files next to the beatmaps (`showFiles.ts`), what a show looks like at a moment (`showPlayer.ts`), the limit on flashes, and the check on whether an element hides notes. It has no DOM dependencies, since the server checks uploads with it. The preview draws them (`src/lib/preview/models/elementModels.ts`), the editor changes them (`src/lib/editor/elements.svelte.ts`). The format is described in `elements.md`; `tests/cases/elements.json` holds cases that every program playing shows has to agree with.

## Sabers

`src/lib/sabers/` holds the own designs, the reader for uploaded `.glb` files, and the site's own file format, see `sabers.md`. `src/lib/server/sabers/` publishes them and does for them what `levels/` and `moderation/` do for levels; notices go through the same takedown process. The site never keeps or hands out an uploaded file, only what it wrote itself. Saber files lie in the same storage as the files of levels, and each side only looks for references to a file in its own tables. That is safe because their files can never be equal: those of sabers begin with a mark of their own.

`POST /api/sabers` is multipart with `model` (the `.glb`), `title`, `description`, `visibility`, the statements `madeOrHoldsRights` and `licence` (`yes`), and `licenceVersion`; it answers `201 { id }`. `DELETE /api/sabers/<id>` is for the maker. `GET /api/sabers/<id>/model` answers with the file for everyone who may see the saber, for previews.

**Shapes** for light shows are the same kind of upload: a 3D model with rights, reports, moderation and notices. They share the table `saber`, whose field `kind` tells the two apart, and all of the code above; the functions take the kind (`ModelKind`). Their addresses begin with `shapes` instead of `sabers`. `src/lib/elements/uploadedShapes.ts` keeps the loaded ones for drawing, picking and measuring.

## Profiles

`src/lib/server/profiles/` keeps what a player shows about themselves: picture, bio, colour, stage, favourite level and saber. The table `profile` (migration `0013_profiles`) has the id of the account; an account without a record has an empty profile. Profiles hold no web addresses and are shown as plain text. A suspended account shows none.

- **Picture.** The browser crops it to a square; `POST /api/profile/picture` (multipart `picture`, for the signed-in account) takes PNG, JPEG or WebP up to 2 MB, and `ffmpeg` writes it anew as a WebP of 256 pixels, so no metadata or other bytes of the upload remain. `DELETE` removes it. It lies in the same storage as the other files, under `/api/files/<hash>.webp`, is deleted when no profile shows it any more, and a database event purges it from Cloudflare.
- **Colour.** `src/lib/shared/profileColors.ts` derives from any colour the shades the profile page uses, so that text stays readable.
- **Stage.** `StageBackdrop.svelte` shows the still picture of the stage and, in large windows with a graphics card and without reduced motion, loads the 3D model after the page.
- **Moderation.** Profile reports are kept in `profileReport` and appear in the report queue. A moderator can remove the picture or the bio and keep an account off the featured players; the account gets the reason by mail.
- **Featured players.** `featuredPlayers.ts` ranks players by the ratings of the past 7 days for their public, visible levels. Each rater counts once for a player, and at least three raters, more of them for than against, are needed. The ranking is kept in memory for five minutes; opting out, hiding and suspension take effect at once.

## Songs

`src/lib/server/songs/` looks after the songs of published levels:

- `mediaTools.ts` runs `fpcalc` and `ffmpeg` on the untrusted song and cover, one at a time, with limits on memory and time. They give the song's fingerprint and length, and a small JPEG of the cover.
- `fingerprint.ts` tells whether two songs are the same recording. The same recording shares nearly the whole song whatever the file format, quality or volume; unrelated songs share less than a quarter; the limit is half. Songs that were sped up, pitched or played anew count as others.
- `songLibrary.ts` keeps the fingerprints in the tables `song` and `songTerm`. A new song is only compared with those that share parts of its fingerprint, found through `songTerm`. A song is forgotten with the last level that uses it, unless a notice or a block refers to it.
- `songBlocks.ts` lists, blocks and unblocks songs for `/admin/songs`. An admin can also drop a song file there to find the levels with it.

## Admin pages

`src/routes/(site)/admin/`, for staff; everybody else gets a 404. Each page and form checks its right itself, forms through `adminAction`. The server's part is in `src/lib/server/admin/`. Decisions go into `moderationLog`, steps of the takedown process into `takedownLog`; `/admin/log` shows both. The account or owner concerned gets the reason by mail.

## Staff roles

An account has the role `user`, `moderator` (limited rights) or `admin` (every right). `src/lib/shared/permissions.ts` lists the rights; `src/lib/server/auth/guards.ts` checks them. A new right is a line in that list and a check with it where it applies.

- Only admins change roles and rights, on `/admin/accounts/<id>`; `/admin/team` lists the staff. Nobody changes their own role, so these pages cannot take the last admin away. `server/grantAdmin.js` makes the first one.
- A moderator's rights are read from the database with every request (`hooks.server.ts`), so a change applies at once. Better Auth accepts neither `role` nor `permissions` from a visitor.
- A suspended account has no rights and cannot become staff.
- Moderators cannot strike or suspend staff or themselves, and cannot decide on their own uploads, profile, or the reports and notices about them.
- What a viewer has no right to is left out on the server: mail addresses, strikes, suspensions, and what was written about copyright notices.

## Rankings, friends and the activity log

`rankings.md` explains stars, points, the recordings of plays, the checks and the verification queue.

- `src/lib/rating/` works out the stars of a difficulty from its notes. It has no dependencies; `tools/rating/` trains its weights.
- `src/lib/server/rankings/` takes plays, keeps the boards and the queue. Everything goes through `Rankings`, which runs changes one after another. A job rates new and changed levels every 20 seconds.
- `src/lib/server/friends/` holds friends, blocks and suggestions. A refused or blocked request looks open to who sent it.
- `src/lib/server/activity/activityLog.ts` notes what accounts do, for 90 days. `record` only adds to a list in memory that is written every few seconds, so it can neither slow a request nor make it fail; a crash loses the last seconds. `activityReads.ts` holds the functions for pages about it. An account that objects is no longer recorded, and what was there is deleted.
- `rankingGuards.ts` decides who may use the queue and who may read the activity log.

## Usage statistics

`src/lib/analytics/` sends what `UsageEvent` lists to PostHog, in its cookieless mode and without recording clicks. `cleanedEvent.ts` replaces addresses with the route's pattern (`/levels/[id]`), since addresses can hold tokens, searches and ids of unlisted levels. Details of an event must never hold what a visitor wrote. Admin pages are not counted.

## Feedback

`/feedback` writes issues through `src/lib/server/feedback/` and shows their state. GitHub is the only place feedback is kept; the server holds the list in memory for five minutes. `feedbackInput.ts` takes mentions, references, HTML and pictures out of what visitors write.

## Takedowns

A complete notice acts without anybody at the site: the level is taken down at once, and everybody involved is told by mail.

1. **Notice.** A form anybody can use without an account asks for everything a notice needs: the work, the address of the level, saber or shape, name and contact, the statements on good faith and accuracy (under penalty of perjury for the right to act), and a signature. The sender confirms their mail address by a link; then the notice counts.
2. **Takedown.** The level disappears from pages, search, API and downloads within minutes, also from Cloudflare's cache. Files are kept locked away as long as a counter-notice is possible, then deleted.
3. **Uploader.** They get the notice with the reason, without contact data beyond what is needed, and may answer with a counter-notice, which asks for its own required statements.
4. **Counter-notice.** It goes to the sender of the notice. If they do not report a court action within 14 business days, the level returns by itself after the 10th.
5. **Repeat infringers.** Strikes count per account; three within a year suspend it. Moderators can give strikes too. A withdrawn notice or an answered counter-notice takes the strike back.
6. **Staydown.** Uploads with the same recording are refused while a takedown stands. Editing never is, see `takedowns.md`.
7. **Misuse.** Limits per sender and address, a hold for the operator when one sender reports unusually many levels or a sender was wrong before, and a full log of every step. The operator can overrule everything.

Every deadline, number and text is configuration, and the operator's details (designated agent, address) are required settings, without which uploads stay switched off in production.

## Look and slicing

`src/routes/layout.css` holds what the parts share: `.panel` (frosted glass), `.note` (buttons that look like notes), `.room` with `.lean-left` and `.lean-right` (panels that stand around the visitor), and the classes every control uses: `.glow` (light on hover, in `--glow-color`) with `.press` or `.press-inside` (push down and spring back).

The document never scrolls. `PageFrame.svelte` keeps the header on top and the footer at the bottom, and only what is between them scrolls. In windows with room for it (the variant `fit:`), a page's columns (`.fills`) take the height that is left and each `.scroll-box` in them scrolls by itself. A new page needs both classes, or it scrolls as a whole.

`src/lib/slicing/` cuts buttons in two. An element with `{@attach sliceable('left' | 'right')}` and a child with `data-face` comes apart along the pointer's way; `cutSignal.ts` tells the katana (`Katana.svelte`) and the sparks of the menu's room (`src/lib/menu/`) where. Dragging through a button uses it like a click. Without the katana on the page, as in the editor, or with reduced motion, buttons are ordinary buttons. Keyboard and screen readers never notice a difference.

## Generating and writing on

`src/lib/generation/` runs the model of [AutoChart](https://github.com/Letsmoe/AutoChart), compiled by `wasm/build.sh`, in a worker. That worker loads the model while the page decodes the song, and has the level's song file encoded by a second worker (`songWorker.ts`, `wasm/song/`) while it writes the notes. It writes whole levels, or only a span of a song: `clip.ts` then cuts out what the model has to hear, and the notes around the span (`src/lib/editor/continuation.ts`) tell it how the mapper places theirs. The generator reads the last eight seconds before what it writes, leans towards the places, cuts and density of all given notes, and keeps the given notes as they are.

`src/lib/editor/rewriting.svelte.ts` is what the editor's buttons use: "Regenerate" and "Continue from here" in the menu that opens at a selection (`SelectionMenu.svelte`), and "Finish in my style". Results go into the level as it is by then, so editing can go on meanwhile.

## Basic light shows

`src/lib/choreography/` writes a first light show for a song, in a worker of the visitor's browser. The button is in the Elements tab (`BasicShowPanel.svelte`, `basicShows.svelte.ts`). The result is made of ordinary light elements in one group, whose ids begin with `basic-`.

1. `songMeasures.ts` hears loudness, bass, highs and beats in stretches of 8 beats. The training measured its songs with the same file.
2. `showPlan.ts` decides from that how lively and how full each stretch is, where something new begins, and which parts look like an earlier one. This is what ties a show to its song.
3. `showWriter.ts` has the network (`showNetwork.ts`, 1.4 MB in `showNetwork.bin`) write rows of choices: a formation, its place, size, colour, light rhythm and movement, or one from before. It learned from the formations in 191 light shows of mappers. It hardly follows the music by itself. `taste` in this file makes figures of several pieces, depth and movement more likely, and the theme (`showThemes.ts`: tunnel, pillars, rays, frames, horizon) nudges the choices towards one character. Light only fades and swells slowly; what happens on the beat is movement.
4. Six shows are written, and `showChoice.ts` keeps the one with the most to see that is not crowded.
5. `formationPlace.ts` and `formationCues.ts` turn the choices into elements and cues: only thin lines, frames, rings and dots, in the colours of the level. `basicShow.ts` moves aside whatever would be in the way of notes, or leaves it out.

## Levels in progress

The editor saves every change in the browser (`src/lib/editor/draftStore.ts`), with the song. With an account it also sends the level without its song to the table `levelInProgress` (`draftSync.ts`, `progressSaver.svelte.ts`, on the server `src/lib/server/levels/levelsInProgress.ts`), at most every eight seconds. A level may take 20 MB zipped without its song, all of an account together 300 MB.

The song follows by itself and only once (`progressSong.ts`, on the server `progressSongs.ts`). It is a file in the storage, named by its hash and shared by all unfinished levels that have the same one; the last of them to go takes it along. Only the owner of the level gets it back. The account takes no song that a notice or a moderator stands against, and gives none back while that is so: the level then stays editable with the visitor's own copy.

Each change names the revision it was made to. If the server has a newer one, the change becomes a level of its own, so two devices never overwrite each other. What was made offline or before signing in is sent when a list of levels in progress is opened. Publishing removes the level from the list.

## The label for generated levels

`src/lib/level/authorship.ts` tells how much of a level a person made. The editor writes into each difficulty's custom data what the generator placed, by moment and shape; notes, bombs and walls that differ from this record were edited by hand. Lights, arcs and chains do not count. Writing parts anew puts them on record again. Below 10 % the level is `aiGenerated` and shows the label "AI Generated". The server works this out from the uploaded zip and does not ask the browser.

A level of the mod carries the generator's seed but no record, so it counts as generated until it has been edited here. Somebody who removes the record and the seed from the files gets around the label.

## Hotkeys

`src/lib/editor/hotkeys/actions.ts` lists everything a key can do in the editor, with ids that must stay because choices are saved under them. `bindings.ts` works out which key does what, `keys.ts` names keys the same way on every keyboard layout, `hotkeys.svelte.ts` loads and saves. `<Kbd action="undo" />` shows the current key on a button.

## Stages

The preview draws every stage of the game as an own model with the same light groups as in the game, so lighting edits show what they do.
Each model is built from a table of numbers in `src/lib/preview/stages/measured/`: places, sizes, angles, lamps with their light ids, ring counts and motions, measured on the game. The tables are generated and hold no meshes, pictures or shaders of the game; `measuredTable.ts` describes the format. A table is loaded when its stage is shown.
Prism and Rock Mixtape 2 have no table and are drawn by `groupStage.ts` from their light groups only.
`simplified` in `stages/catalog.ts` marks stages whose shapes visibly differ from the game's; the editor tells the user. Take it off only after comparing the stage with measurements.
A visitor who owns the game may additionally load the stages from their own copy: the conversion happens on their PC, the result is kept in their browser, and it is never uploaded.
The stage picker's pictures (`src/lib/assets/stages/`) are rendered from the site's own models by `node tools/stage-pictures/render.mjs`; run it again after changing a model.
