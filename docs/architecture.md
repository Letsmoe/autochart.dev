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
| `src/lib/editor/`       | What the editor does: selecting, undo, hotkeys, saves |
| `src/lib/preview/`      | The 3D view and its stages                            |
| `src/lib/elements/`     | Light shows, see [elements.md](elements.md)           |
| `src/lib/choreography/` | Generates simple light shows                          |
| `src/lib/sabers/`       | Sabers and shapes, see [sabers.md](sabers.md)         |
| `src/lib/rating/`       | Works out how hard a level is                         |
| `wasm/`                 | Builds the generator from the mod's code              |
| `tools/`                | Scripts you run by hand                               |

Imports from `src/lib` start with `#lib/`.

## Good to know

- **A level is a normal Beat Saber zip**, with `Info.dat`, the difficulties, the song and a cover. Light shows are extra files that the game ignores without the mod.
- **`src/lib/level/` and `src/lib/elements/` run in the browser and on the server.** Don't use the DOM or Node in them.
- **The mod uses `/api/v1/`.** People don't update their mod right away, so you can add fields there, but never change or remove one.
- **The stages are our own models**, built from measurements of the game. No game files are used.
- **Pages don't scroll as a whole.** Only the part between header and footer does. Put `.fills` and `.scroll-box` on the columns of a new page.
- **Unfinished levels are saved in the browser first**, then in the account if there is one. If two devices change the same level, both versions are kept.
