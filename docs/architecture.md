# Finding your way around

The site is a SvelteKit app written in TypeScript, with Svelte 5, Tailwind and three.js. Data is stored in SurrealDB. Levels are generated in the visitor's browser, not on the server.

## Where things are

| Folder                  | What's in it                                          |
| ----------------------- | ----------------------------------------------------- |
| `src/routes/(site)/`    | The pages                                             |
| `src/routes/editor/`    | The editor's page                                     |
| `src/routes/api/`       | What the pages and the mod talk to                    |
| `src/lib/server/`       | Everything that only runs on the server               |
| `src/lib/shared/`       | Rules the browser and the server both need            |
| `src/lib/components/`   | Buttons, dialogs, cards and other parts of the pages  |
| `src/lib/level/`        | Reads and writes Beat Saber levels                    |
| `src/lib/generation/`   | Runs the level generator                              |
| `src/lib/patterns/`     | Saved note patterns and their previews                |
| `src/lib/editor/`       | What the editor does: selecting, undo, hotkeys, saves |
| `src/lib/learn/`        | The mapping lessons, their rules and their music      |
| `src/lib/sharing/`      | Merges the changes of several people in one level     |
| `src/lib/preview/`      | The 3D view and its stages                            |
| `src/lib/clips/`        | Makes videos of replays in the browser                |
| `src/lib/elements/`     | Light shows, see [elements.md](elements.md)           |
| `src/lib/choreography/` | Generates simple light shows                          |
| `src/lib/stages/`       | Saved stages, see [elements.md](elements.md)          |
| `src/lib/sabers/`       | Sabers and shapes, see [sabers.md](sabers.md)         |
| `src/lib/rating/`       | Works out how hard a level is                         |
| `wasm/`                 | Builds the generator from the mod's code              |
| `tools/`                | Scripts you run by hand                               |

Imports from `src/lib` start with `#lib/`.

## Good to know

- **A level is a normal Beat Saber zip**, with `Info.dat`, the difficulties, the song and a cover. Light shows are extra files that the game ignores without the mod.
- **`src/lib/level/` and `src/lib/elements/` run in the browser and on the server.** Don't use the DOM or Node in them.
- **360° and 90° levels keep turns, not sides.** `rotationEvents` is the list of version 3: each turn counts for everything after it, and all objects of one beat share a side. Use `laneRotations` from `src/lib/level/laneRotations.ts` to ask for a side and `src/lib/editor/laneEditing.ts` to change one.
- **The mod uses `/api/v1/`.** People don't update their mod right away, so you can add fields there, but never change or remove one.
- **The stages are our own models**, built from measurements of the game. No game files are used.
- **Pages don't scroll as a whole.** Only the part between header and footer does. Put `.fills` and `.scroll-box` on the columns of a new page.
- **Unfinished levels are saved in the browser first**, then in the account if there is one. If two devices change the same level, both versions are kept.
- **A level that several people edit is saved change by change.** The server puts the changes into one order, checks and stores each and sends it to everybody over `/api/levels-in-progress/[id]/live`. Every browser applies its own changes at once and puts those of the others below them. `src/lib/sharing/` runs on both sides and must do the same on each. When you add a field to levels or light shows, add it to `src/lib/sharing/shapes.ts` too.
- **Versions of a level are zips of its charts, without song and cover**, and only its owner gets them. Without an account they stay in the browser. While several people edit, the server keeps them in `Room`. See `src/lib/versions/` and `src/lib/server/versions/`.

## Extended levels

Levels for the mod Mapping Extensions put objects beside the 4 × 3 grid and between its cells. `src/lib/level/mappingExtensions.ts` explains the numbers and is the only place that knows them.

- **In the editor, places are in cells**, so 1.5 is between two columns and -1 left of the grid. Only the files have the mod's numbers.
- **Nobody sets the requirement by hand.** `requirementsOf` works it out from the objects whenever a level is written.
- **The placement grid belongs to the level** and lies in `_customData` of its Info.dat. Without one, the editor keeps to the 4 × 3 grid.
- The game's mod reads the same numbers in `core/`, so change both together.

## Viewers

The owner of an unfinished level can show it to others, at `/watch/[id]`. The id is not the level's own, so nobody can get at the level itself with it.

- **Every request asks again** whether the level may be seen: `openLevels.watched` in `src/lib/server/sharing/openLevels.ts`. After anything that could end it, such as a moderator's decision, a notice or a suspension, call `openLevels.closeForbidden()`, which also ends the open connections.
- **Viewers cost the mappers next to nothing.** They are a `Crowd` of their own in each room. What happens is gathered for a quarter of a second, then encoded once for all of them.
- **Who watches is never stored.** The connections are only counted while they are open.
- **Comments keep their moment in the song in seconds**, not beats, so a new beat grid leaves them where they are. They name their difficulty by characteristic and name and outlast it. They are deleted with the unfinished level, not when it is published.
