# Command Reference

A personal cheat sheet of the commands/workflows that are easy to forget between
stretches of not touching this repo. For the generic Epic Stack docs
(deployment, secrets, etc.) see the other files in `docs/`.

## Prisma Studio against production

Two terminals needed.

Terminal 1 — start Studio on the primary Fly machine:

```sh
fly ssh console -C "npx prisma studio" -s --app pdlocal
```

`-s` lets you pick the instance if there's more than one running — only the
`primary` one (check with `fly status --app pdlocal`) can be written to.

Terminal 2 — proxy it to a local port:

```sh
fly proxy 5556:5555 --app pdlocal
```

Then open **http://localhost:5556**. Close both terminals when done.

If you kill the terminals and the port still responds (SSH can leave the remote
`prisma studio` process running), find and kill it directly — there's no `ps` in
the container:

```sh
fly ssh console --app pdlocal -C "sh -c 'for p in /proc/[0-9]*; do pid=\$(basename \$p); cmd=\$(tr \"\\0\" \" \" < \$p/cmdline 2>/dev/null); echo \"\$pid: \$cmd\"; done'"
```

Find the `prisma studio` PIDs in the output, then:

```sh
fly ssh console --app pdlocal -C "sh -c 'kill <pid1> <pid2> <pid3>'"
```

## Backing up the production database

Take one before merging anything with a destructive migration. Run both on the
same day (`$(date +%F)` fills in today's date locally, e.g.
`backup-2026-12-10.db`).

Create the backup on the machine. `litefs export` takes a consistent snapshot;
don't just copy `/litefs/data/sqlite.db`, which could catch it mid-write:

```sh
fly ssh console --app pdlocal -C "sh -c 'mkdir -p /backups && litefs export -name sqlite.db /backups/backup-$(date +%F).db'"
```

Download it to a private folder in your home directory, **never into the repo**:
a backup in the project folder was once committed and pushed to the public repo
by accident.

```sh
mkdir -p ~/dbdumps/pdlocal && chmod 700 ~/dbdumps/pdlocal
fly ssh sftp get /backups/backup-$(date +%F).db ~/dbdumps/pdlocal/prod_backup.$(date +%F).db --app pdlocal
```

`/backups` isn't on the persistent volume, so the server's copy is gone after
the next deploy or restart. The downloaded file is the real backup. It contains
every user's email, password hash and sessions: keep it somewhere private.
`.gitignore` also ignores `*.db` files as a backstop. To restore, see "Manual DB
restoration" in `docs/database.md` (it overwrites the live database).

## Fly logs

```sh
fly logs --app pdlocal -n          # recent logs, unfiltered
fly logs --app pdlocal -n | grep -i "resend\|email"   # filter for a topic
```

## Testing Resend directly from prod (bypassing the app)

Useful when an email silently doesn't arrive and the app logs show nothing
useful. Checks the real API key/domain status without guessing:

```sh
fly ssh console --app pdlocal -C "node -e \"
fetch('https://api.resend.com/emails', {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ from: 'hello@pdlocal.org', to: 'YOUR_EMAIL', subject: 'test', html: '<p>test</p>', text: 'test' }),
}).then(async r => { console.log('STATUS', r.status); console.log(await r.text()); }).catch(e => console.log('FETCH_ERROR', e));
\""
```

Also handy for checking env vars are actually set on the machine without
printing the full secret:

```sh
fly ssh console --app pdlocal -C "sh -c 'echo LEN=\$(echo -n \"\$RESEND_API_KEY\" | wc -c); echo PREFIX=\$(echo \"\$RESEND_API_KEY\" | cut -c1-6)'"
```

## Resend domain verification gotcha

Adding DNS records in Resend's "Add domain" wizard and clicking **"I've added
the records"** does NOT trigger verification — it just dismisses that step. You
have to go to the domain's own page (resend.com/domains/<id>) and click
**"Verify DNS records"** separately, or the domain sits at "Not Started" forever
even with correct DNS. If a record shows "Missing" after that, double check the
exact DNS entry at Hover (`send` vs `rsend` is an easy typo).

## react-email preview tool

```sh
npm run email
```

Opens a local preview server (`http://localhost:3002` or next free port) listing
every template in `app/components/emails/`. Each template file needs a **default
export** with default prop values (not just the named export used by the app)
for the preview to render it — see any existing file in that folder for the
pattern.

## Running e2e tests when port 3000 is taken

If another project's dev server (e.g. SteelCityBG) is already on 3000,
Playwright's `reuseExistingServer` will silently hit that instead of this app.
Don't kill someone else's process — just pick a different port:

```sh
PORT=3100 npx playwright test tests/e2e/onboarding.test.ts --workers=1
```

`--workers=1` also avoids some pre-existing flakiness from parallel workers
racing on the same SQLite dev DB.

## GitHub Actions secrets vs. Fly secrets — these are separate

Setting a Fly secret (`fly secrets set RESEND_API_KEY=...`) only affects the
deployed **production** app. PR **review apps** (`.github/workflows/ci-cd.yml`,
the `review-app` job) pull their secrets from GitHub Actions repo secrets
instead (Settings → Secrets and variables → Actions). If you want a PR preview
to actually send email, you need to add the same key there too, separately from
the Fly secret.
