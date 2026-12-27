# AutoChart web

A website for community-made Beat Saber levels: generate a level from a song in the browser, edit
it, publish it, and let others find, preview and download it. SvelteKit, SurrealDB, Better Auth.
`docs/architecture.md` describes the parts, `docs/takedowns.md` the handling of copyright notices,
`CONTRIBUTING.md` how to take part.

Not affiliated with Beat Games.

## Developing

Needed: [Bun](https://bun.sh) 1.3, Node 26, Docker, Linux with `ffmpeg` and `fpcalc` (Debian's
`libchromaprint-tools`), which check uploaded songs.

```sh
bun install
docker compose -f compose.dev.yaml up -d --wait   # database, and a mail catcher on port 18025
cp .env.example .env                              # set ORIGIN=http://localhost:5173 and a secret
bun run dev
```

The generator in the editor needs files that are built, not checked in: `./wasm/setup.sh`, then
`./wasm/build.sh` (needs the AutoChart sources and models, see the script).

```sh
bun run lint
bun run check
bun run test:unit --run     # no services needed
bun run test:integration    # needs compose.dev.yaml
bunx playwright install chromium
bun run test:e2e            # needs compose.dev.yaml; builds and starts the app itself
```

Make an account an admin, who gets the pages under `/admin` for reports, takedowns, blocked songs,
strikes and bans:

```sh
node --env-file=.env server/grantAdmin.js <mail address>
# production
docker compose exec app node server/grantAdmin.js <mail address>
```

## Running it

The site runs at `https://autochart.dev` behind Cloudflare.

1. Build the generator files (above), so that `static/generation` goes into the image.
2. `cp .env.example .env` and set: `ORIGIN`, a fresh `BETTER_AUTH_SECRET`
   (`openssl rand -base64 32`), new passwords for the app's database
   user and for root, the mail server, and what the legal pages show:
   `OPERATOR_NAME`, `OPERATOR_ADDRESS`, `OPERATOR_EMAIL`, `OPERATOR_PHONE`, `AGENT_NAME`,
   `AGENT_ADDRESS`, `AGENT_EMAIL`, `AGENT_PHONE`, `MAIL_PROVIDER` and `TERMS_DATE`. Uploads are
   switched off while one of these ten is missing, and its name shows in brackets on the page.
3. Create the bucket for the uploaded files and set the `R2_*` variables, see below. The app does not
   start without them.
4. `docker compose up -d --build --wait`

The app signs in to the database as its own user, which may only touch this one database. The
`database-setup` service creates it with the root user, which the app never sees.

`DONATION_URL`, for example a Ko-fi page, is optional: it puts “Support the site” into the footer.

`BASIC_SHOWS=true` lets the editor generate basic light shows. It is experimental and off by default.

Only the app is reachable, on `127.0.0.1:${APP_PORT:-3000}`; the database has no published port. Run
one instance of the app: rate limits and the takedown job live in it.

### Deploying from GitHub

Instead of these steps, the workflow “Deploy” (Actions → Deploy → Run workflow) builds the image,
writes the `.env` file from the repository's secrets and starts both on the server over SSH. It stops
if a detail for the legal pages is missing. The server needs Docker with Compose.

The generator files come from the release `generator` of the repository. After building new ones:

```sh
tar --create --gzip --file generation.tar.gz --directory static generation
gh release upload generator generation.tar.gz --clobber
```

Secrets, under Settings → Secrets and variables → Actions:

| Secrets                                                                                                                     | For                                                             |
| --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_KEY`, `DEPLOY_KNOWN_HOSTS`                                                            | The server: address, user, private key, output of `ssh-keyscan` |
| `TUNNEL_TOKEN`                                                                                                              | The Cloudflare Tunnel, see below                                |
| `BETTER_AUTH_SECRET`, `SURREALDB_PASSWORD`, `SURREALDB_ROOT_PASSWORD`                                                       | Random values                                                   |
| `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`                                                      | Uploaded files                                                  |
| `BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY`                                                                    | The daily backup, see below                                     |
| `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`                                                                               | Mail                                                            |
| `OPERATOR_*`, `AGENT_*`, `MAIL_PROVIDER`, `TERMS_DATE`                                                                      | The legal pages, see step 2 above                               |
| `OAUTH_GITHUB_CLIENT_ID`, `OAUTH_GITHUB_CLIENT_SECRET`, `OAUTH_GOOGLE_CLIENT_ID`, `OAUTH_GOOGLE_CLIENT_SECRET`              | Optional: sign-in. GitHub allows no names that begin `GITHUB_`  |
| `POSTHOG_KEY`, `FEEDBACK_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Optional, see below                                             |

`DONATION_URL` is a variable there, not a secret.

Visitors come through a Cloudflare Tunnel, so the server's firewall only has to let SSH in. Create the
tunnel in the Cloudflare dashboard, publish `http://app:3000` under the site's address, and set
`TUNNEL_TOKEN`, the long value in the install command it shows.

### Uploaded files

Levels, with their songs and covers, are kept in a Cloudflare R2 bucket.

1. In the Cloudflare dashboard under R2, create a bucket and specify the jurisdiction "European
   Union". It cannot be changed later.
2. Leave public access and custom domains off. The app hands the files out itself, so that a level
   that is taken down cannot be reached around it.
3. Create an API token with "Object Read & Write" for this bucket only, and set:

| Variable               | Value                                              |
| ---------------------- | -------------------------------------------------- |
| `R2_ENDPOINT`          | `https://<account id>.eu.r2.cloudflarestorage.com` |
| `R2_BUCKET`            | Name of the bucket                                 |
| `R2_ACCESS_KEY_ID`     | "Access Key ID" of the token                       |
| `R2_SECRET_ACCESS_KEY` | "Secret Access Key" of the token, shown only once  |

Development and tests use the folder `DATA_DIRECTORY` instead.

### Before opening uploads

- Have `docs/takedowns.md`, the texts and the pages under `/legal` reviewed.
- Register the designated agent with the US Copyright Office
  (<https://www.copyright.gov/dmca-directory/>) with the same details as `AGENT_*`. The registration expires after three years.
- The privacy notice names the services this site uses and says that the server logs no visits. Keep it
  true: change it with the host, and switch off the access log of a proxy in front of the app.

### Cloudflare

- Reach the app through a Cloudflare Tunnel, or a reverse proxy that only accepts Cloudflare. Then
  set `TRUST_CLOUDFLARE=true`. Never set it while the port can be reached around Cloudflare: the
  visitor's address would be whatever the request claims. While it is `false` behind a proxy, all
  visitors share the rate limits.
- Cache: add a rule that makes `/api/files/*` eligible for caching and respects the origin's
  headers. With `CLOUDFLARE_API_TOKEN` (permission "Cache Purge") and `CLOUDFLARE_ZONE_ID`,
  files are cached for a day and purged as soon as a level is taken down, hidden, deleted or
  replaced; without them files are cached for five minutes. Downloads answered by Cloudflare are not
  counted.
- Cache, for the level generator (32 MB for each new visitor): add a second rule that makes
  `/generation/*` eligible for caching and respects the origin's headers. Cloudflare does not cache
  `.onnx`, `.wasm` and `.mjs` files by itself. Their addresses hold a hash of their content, so
  nothing has to be purged after an update.
- Switch off Rocket Loader and Email Address Obfuscation; both change the pages' scripts.
- Optionally create a Turnstile widget and set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.

### Sign-in through other services

Optional. Each button shows once both values of its service are set. Create an OAuth app with the
service and enter the redirect address there:

| Service  | Variables                                      | Redirect address                                   |
| -------- | ---------------------------------------------- | -------------------------------------------------- |
| Google   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`     | `https://autochart.dev/api/auth/callback/google`   |
| Facebook | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | `https://autochart.dev/api/auth/callback/facebook` |
| GitHub   | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`     | `https://autochart.dev/api/auth/callback/github`   |

### Usage statistics

Optional, with [PostHog](https://posthog.com). Nothing is counted without `POSTHOG_KEY`.

1. Create a project of its own for this site, in PostHog's EU region.
2. Under Settings → Web analytics, switch on "Enable cookieless tracking". PostHog throws all events
   away otherwise.
3. Accept PostHog's data processing agreement. The privacy notice says that events are kept for a year,
   as on the free plan; change it with the plan.
4. Set `POSTHOG_KEY` to the project key, which begins with `phc_`.

### Feedback

Optional. The form at `/feedback` turns suggestions and problems into issues on GitHub.

1. Create a fine-grained token for that one repository with the permission "Issues: read and write".
2. Set `FEEDBACK_REPOSITORY` (`owner/name`) and `FEEDBACK_TOKEN`.

The page shows all issues with the label `feedback`, read again every five minutes:

| On GitHub                           | On the site |
| ----------------------------------- | ----------- |
| Open                                | Open        |
| Open, with the label `planned`      | Planned     |
| Closed as completed                 | Done        |
| Closed as not planned, or duplicate | Not shown   |

### Mail

Accounts and takedowns depend on mails arriving. Set these DNS records for the sending domain, with
the values of your mail provider (not proxied by Cloudflare):

| Record | Name                                  | Value                                                           |
| ------ | ------------------------------------- | --------------------------------------------------------------- |
| SPF    | `autochart.dev` TXT                   | `v=spf1 include:<provider's domain> -all`                       |
| DKIM   | `<selector>._domainkey.autochart.dev` | TXT or CNAME with the key the provider shows                    |
| DMARC  | `_dmarc.autochart.dev` TXT            | `v=DMARC1; p=quarantine; adkim=s; aspf=r; rua=mailto:<mailbox>` |

Start DMARC with `p=none`, read the reports, then tighten. `MAIL_FROM` has to use the domain the
records are for, for example `AutoChart <no-reply@autochart.dev>`.

### Backup and restore

With `COMPOSE_PROFILES=backup` the service `backup` exports the database every night to an R2
bucket of its own. If that fails, `OPERATOR_EMAIL` gets a mail. The workflow “Deploy” also makes a backup
before it starts the new version, and stops if that fails. By hand:

```sh
docker compose run --rm --no-deps backup node server/backup.js --once
```

1. Create a second private bucket in the same jurisdiction as the first, with a rule that deletes
   the backups, as the privacy notice promises to do that within 30 days, and one that keeps them from
   being deleted earlier:

   ```sh
   bunx wrangler r2 bucket create autochart-backups -J eu
   bunx wrangler r2 bucket lifecycle add autochart-backups delete-after-29-days "" --expire-days 29 -J eu
   bunx wrangler r2 bucket lock add autochart-backups keep-28-days "" --retention-days 28 -J eu
   ```

2. Create an API token with "Object Read & Write" for this bucket only, and set `BACKUP_R2_BUCKET`,
   `BACKUP_R2_ACCESS_KEY_ID` and `BACKUP_R2_SECRET_ACCESS_KEY`.

The uploaded files are not part of it: R2 keeps several copies of each, but a file that is deleted is
gone.

To restore, download a backup from the bucket and unpack it with `gunzip` to `database.surql`.
Restore into an empty volume, `down -v` deletes the current database.

```sh
set -a; . ./.env; set +a
docker compose down -v
docker compose up -d --wait surrealdb
docker compose cp database.surql surrealdb:/data/restore.surql
docker compose exec -T surrealdb /surreal import --log error -e http://127.0.0.1:8000 \
  -u "$SURREALDB_ROOT_USERNAME" -p "$SURREALDB_ROOT_PASSWORD" \
  --ns "$SURREALDB_NAMESPACE" --db "$SURREALDB_DATABASE" /data/restore.surql
docker compose up -d --wait
```

A restored backup brings back levels that were taken down after it was made. Compare the takedown
log before going online again.

## API for the mod

`GET /api/v1/levels?query=&difficulty=&sort=new|rating|downloads|recommended&page=0` and
`GET /api/v1/levels/<id>`, public, 120 requests a minute per address. The shape is in
`docs/architecture.md`; fields are only ever added.
