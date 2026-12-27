# Contributing

Bug reports, ideas and pull requests are welcome. For anything larger than a fix, please open an
issue first, so that nobody works for nothing.

`README.md` tells how to set the site up, `docs/architecture.md` which part does what.

## Before a pull request

```sh
bun run format     # Prettier: spaces, line breaks, order of classes
bun run lint       # Prettier and ESLint, without changing anything
bun run check      # types, also in Svelte files
bun run test       # unit, integration and browser tests; the last two need compose.dev.yaml
```

CI runs the same. New behaviour and fixed bugs come with a test; pure clean-ups do not need one.

| What                                           | Where the test goes                       |
| ---------------------------------------------- | ----------------------------------------- |
| Logic without a browser or a database          | beside the file as `*.test.ts`            |
| Shared by several parts, or the server's input | `tests/unit/`                             |
| Services with the real database                | `tests/integration/`                      |
| Whole visits in a browser                      | `tests/e2e/`, few, for the important ways |

Browser tests take `test` from `tests/support/browserTest.ts`. It leaves out the drawing of the 3D
views; a test that looks at them has `@draws3d` in its title.

## Code

ESLint checks what a tool can check. The rest:

- **Names** are whole words: `difficultyIndex`, not `diffIdx`.
- **Functions** do one thing and return early. More than two levels of indentation in a function are
  a sign that a part of it wants a name of its own.
- **Conditions** are written out with `if`. Ternaries stay in markup, for one class or attribute.
- **Comments** say what the code cannot: units, reasons, contracts, limits of a browser. They describe
  the code as it is, not how it came to be. Every component starts with `<!-- @component … -->`, and
  every module whose name does not say it all with `/** … */`.
- **Components** take data through props. Only pages and the parts in `components/site` talk to the
  server.
- **Buttons** that change something send a request with `send` from `siteRequest.ts` and answer with
  `showToast`, without loading a page. Forms with several fields are real forms with `enhance`.
- **The server trusts nothing.** What comes in goes through a `parse…` function, which throws a
  `RequestError` with a message for the visitor. Queries use `surql` with values as parameters.
- **The database** changes through a new numbered file in `src/lib/server/db/migrations/`, listed in
  its `index.ts`. Files that are released are never edited.

## What cannot be accepted

Nothing from Beat Saber may be in the repository or on the server: no models, textures, sounds,
fonts or screenshots, and no copies of its stages made with its data. The same goes for songs and
covers in the repository, also in tests; `tests/support/levelFixture.ts` makes up its own levels, and
`tests/support/songs.ts` their songs.

## Security

Please do not report security problems in public issues. Use “Report a vulnerability” in the
repository's Security tab.
