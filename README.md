# linejs-autosend

Schedule LINE group messages from your own LINE account. Set up rounds with a time and the days they run, choose the groups, write a message for each group, and see every send in the history. Everything is done in the web console; no commands needed after setup.

pnpm monorepo:

- `apps/api`: NestJS (ESM). It holds the scheduler, the delivery journal (PostgreSQL via TypeORM) and the LINEJS gateway.
  - `src/modules/<domain>/` — `auth` (e-mail login), `workspace` (teams, members, invitations), `line` (account, login, session), `schedule` (rounds, sending, history), `oa` (case acknowledgements), `events` (live feed). Each module has four layers, controller → service → gateway / repository, which talk through `port/` (abstract classes); `dto/` (zod request and response schemas) and `model/` (domain types, entities, typed errors) are shared contracts. One use case per service file.
  - `src/shared/` — config (environment checked by zod at startup), database (TypeORM options, migrations), HTTP (local-only guard, zod pipe, one error filter), change feed.
  - Imports across folders use `#modules/…` and `#shared/…` (package.json `imports`), never `../`; `pnpm lint` also runs `scripts/check-layers.mjs`.
- `apps/web`: Angular console (signals, zoneless) styled with Tailwind CSS v4 and spartan-ng.
  - `src/shared/ui/` — spartan helm components generated into the repo and restyled to the console's look (`ng g @spartan-ng/cli:ui <name>` from `apps/web`; spartan's CLI runs `npm install`, so delete any `package-lock.json` it leaves and run `pnpm install`).
  - `src/styles.css` — Tailwind entry, design tokens (spartan names mapped onto the console palette), and the screen-specific styles spartan has no component for, kept in `@layer components` so utilities win.

## Run it

```sh
nvm use                 # Node 24 (.nvmrc)
pnpm install
cp .env.example .env
pnpm db:up              # PostgreSQL 17 in Docker on 127.0.0.1:5433
pnpm build
pnpm start              # http://127.0.0.1:4314
```

Migrations run on start. To run them by hand: `pnpm migration:run` or `pnpm migration:revert`.

Then, in the console:

0. **Create an account and a team.** Rounds, history and acknowledgements belong to a team; you can invite others to it (see Teams below).
1. **Connect LINE** ("เชื่อมต่อบัญชี LINE"). The first time, this creates the team's first LINE account. Scan the QR with the LINE app on your phone, then type the PIN the page shows. The QR and PIN expire after 3 minutes; the page counts down. Each account's session is saved to `apps/api/runtime/line-accounts/<id>/line-session.json` (folder `0700`, file `0600`) and is never committed. A session saved by an older version (`runtime/line-session.json`) moves to the oldest team's first account, so no new scan is needed.
2. **Add a round.** Give it a name, a time (Bangkok), the days it runs (every week on chosen weekdays, or once on a date picked in the calendar), and its groups. Each group gets its own message.
3. **Test it.** Use "ส่งทดสอบ" on a group in the editor, or "ส่งทันที" on a round. Each asks for confirmation first.

To try the console without LINE, set `LINE_FAKE=1` in `.env`. Login, groups and sends are then simulated.

LINE is reached through [LINEJS](https://github.com/evex-dev/linejs) inside the server (`LINE_DRIVER=sdk`, the default). `LINE_DRIVER=cli` falls back to one LINEJS CLI process per call. Both read and write the same per-account session file, so switching needs no new login.

A team can have up to `LINE_ACCOUNTS_PER_WORKSPACE` (3) LINE accounts, added on the ทีม page. The header shows one of them (switch when there are several); each round picks the account it sends from (none picked = the team's first). Only the owner adds, removes, connects and disconnects accounts; one QR at a time per team. An account a round still uses cannot be removed.

## Messages

Placeholders are filled when the message is sent:

| Placeholder | Example                                                                         |
| ----------- | ------------------------------------------------------------------------------- |
| `{เลขที่}`    | `TK-20261208-0800-1-03`: a ticket number, unique per round, day, time and group |
| `{วันที่}`     | `8 ธันวาคม 2569`                                                                 |
| `{วัน}`      | `วันอังคาร`                                                                       |
| `{เวลา}`    | `08:00`                                                                         |
| `{รอบ}`     | the round's name                                                                |
| `{กลุ่ม}`     | the group's name                                                                |

A newly added group starts with a case-notice template, which you can edit.

## Delivery rules

- **Due window.** A round runs at its set minute on its chosen days. If the server was down at that minute, the round still goes out when the server comes back, as long as that is within 15 minutes. A round saved after its time waits for the next day it runs. A one-time round goes out on its date only; one switched on for a moment already past is refused.
- **No double sends.** Before calling LINE, each `(round occurrence, group)` row is claimed as `sending` under a unique key in PostgreSQL. Polls, manual sends and several server processes therefore never send the same occurrence to a group twice. A crash leaves evidence: rows still `sending` at startup become `unknown`.
- **Session check.** The LINE session is verified once per round. If it has expired, nothing is sent and every group is marked `failed`, which is safe to send again.
- **Statuses:**

  | Status    | Meaning                                                             | Sent again?                                |
  | --------- | ------------------------------------------------------------------- | ------------------------------------------ |
  | `sent`    | LINE returned a message ID for that group                           | no                                         |
  | `failed`  | stopped before the send command ran                                 | yes, on the next attempt or with "ส่งอีกครั้ง" |
  | `unknown` | the send may have reached LINE (timeout, unreadable receipt, crash) | only by hand, after checking the group     |

- **Pacing.** Calls to one LINE account run one at a time, with at least 1.2 s between two sends from it, even when two rounds overlap. Accounts never share their pace to go faster.
- **Case acknowledgements (LINE OA).** Each team can set up one LINE OA on the ทีม page (owner): its channel secret and, for replies, its channel access token, stored sealed with AES-256-GCM under `APP_SECRET_KEY` and never shown again. Its webhook is `POST /api/oa/<id>/webhook` (the only route open to other machines; it must carry that channel's signature). A group message `แจ้งเคส <number>` gets a Flex card with a "รับทราบ" button; each press is recorded once per person per case in that team and confirmed in the group. The console lists them under การรับทราบ. Reply messages do not use the push quota.
- **Login.** The console asks for an e-mail and password (the first visit creates the account). Passwords are stored as scrypt hashes; the session cookie is HttpOnly and SameSite=Lax, lasts 30 days, and only its SHA-256 is kept in the database. Every API route needs a session except signing up, logging in and the OA webhook. Five wrong passwords for one e-mail (known or not) within 15 minutes lock that e-mail for 15 minutes (429), counted in PostgreSQL (`login_attempts`); a successful login resets the count.
- **Teams.** Everything a round touches lives in a team, under `/api/w/<team>/…`. Roles: owner (members, invitations, name, transfer, delete), editor (rounds and sends), viewer (reads only). Someone outside the team, or a deleted team, gets 404; a weaker role gets 403. The owner invites by e-mail and role and passes on the link (valid 7 days, only its hash is stored); the invited person must log in with that e-mail. Limits (environment): own at most `WORKSPACE_MAX_OWNED` (2) teams, belong to at most `WORKSPACE_MAX_JOINED` (5), at most `WORKSPACE_MAX_MEMBERS` (5) people per team, pending invitations included. Deleting a team stops its rounds at once, logs its LINE accounts out (their session files are deleted) and hides it; the owner can restore it for 30 days, after which a daily job removes it with all its data. Data saved before teams existed moved into a first team for the first user.
- **Local-only API.** The server listens on `127.0.0.1` only. The API also refuses requests whose Host or Origin is not this machine, so other websites cannot use your LINE account through it.

## Checks

```sh
pnpm check        # lint (ESLint, strict, layer check) + format:check (Prettier) + typecheck + tests — also the pre-push hook
pnpm test         # unit, service and DTO tests, plus every endpoint over HTTP (in-memory repositories, LINE faked)
TEST_DATABASE_URL=postgres://… pnpm test   # also the TypeORM repositories and the HTTP suite on a real, throwaway PostgreSQL
E2E_DATABASE_URL=postgres://… pnpm test:e2e # Playwright journeys against the built app, LINE faked (wipes that database)
```

Errors leave the API as `{ "error": { "code", "message" } }` with a stable code and a Thai message.

CI (`.github/workflows/ci.yml`) runs all of the above on every push and pull request, with PostgreSQL 17 as a service.

## Live updates

The console listens to `GET /api/w/<team>/events` (server-sent events). The server announces only _what_ changed in that team (`deliveries`, `schedules`, `acknowledgements`, `workspace`, and `account`), and the page then reloads that part. If the stream drops, the browser reconnects by itself and the page polls every 60 s until it does. The LINE session is checked every 10 minutes and right before each round, so a dropped session shows a warning before a round is due. Every connection, drop and disconnection is kept in `session_events` and listed under History ("ประวัติการเชื่อมต่อบัญชี LINE") with the reason (logged out from the LINE app, LINE refusing the token, or unclear) and how long the connection lasted. A check that could not reach LINE is shown as temporary and is never counted as a drop. The account's profile picture comes from LINE's CDN; only its path is read from the cached profile.

## Notes

- LINEJS is an unofficial client for a personal LINE account. Automated sending can get the account limited by LINE, so use an account you are prepared to risk.
- A LINE group's id in the Messaging API (`C…`) may not match LINEJS's chat id (`c…`); the acknowledgements page matches group names case-insensitively and otherwise shows a short id.
