# Contributing

Bug reports, ideas and pull requests are all welcome. If you're planning something bigger, open an issue first so we can talk about it before you put in the work.

## Setup

You need Linux, [Bun](https://bun.sh) 1.3, Node 26, Docker, `ffmpeg` and `fpcalc` (in Debian's `libchromaprint-tools`).

```sh
bun install
docker compose -f compose.dev.yaml up -d --wait
cp .env.example .env
```

In `.env`, set `ORIGIN` to `http://localhost:5173` and `BETTER_AUTH_SECRET` to a long random text. Then download the level generator, which is too big for the repository:

```sh
curl -sSfL https://github.com/Letsmoe/autochart.dev/releases/download/generator/generation.tar.gz | tar --extract --gzip --directory static
```

Start the site with `bun run dev` and open <http://localhost:5173>. No real mails are sent. They all land at <http://localhost:18025>, including the one that confirms your account.

[docs/architecture.md](docs/architecture.md) shows where to find things in the code.

## Before you open a pull request

```sh
bun run format
bun run lint
bun run check
bun run test
```

The browser tests need `bunx playwright install chromium` once.

If you fix a bug or change how something behaves, add a test:

- next to the file as `*.test.ts` for plain logic
- in `tests/integration/` if it needs the database
- in `tests/e2e/` if it needs a browser

## Code style

Prettier and ESLint take care of most of it. Beyond that:

- Write names out: `difficultyIndex`, not `diffIdx`.
- Keep functions short, return early, and don't nest more than two levels deep.
- Use `if` instead of ternaries. In markup, a ternary for a class or an attribute is fine.
- Only comment what the code can't tell you, like a unit or the reason for something odd.
- Check everything that reaches the server, and pass values to queries as parameters.
- To change the database, add a new migration. Never edit an old one.

## Please don't add

- anything from Beat Saber itself: models, textures, sounds, fonts or screenshots
- real songs or covers, not even in tests. `tests/support/` can make some up for you.

## Licence

The code is under the [PolyForm Shield licence](LICENSE). By opening a pull request, you agree that your changes are published under it, and that I can also use them in AutoChart under other terms.

## Security problems

Please don't open a public issue. Use "Report a vulnerability" in the Security tab instead.
