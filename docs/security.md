# Security (0.27.0)

What StudyForge protects, who might attack it, what it refuses, and what it still does not do. Sections 1 to 6 were
written before the code, as the plan for `0.27.0`; sections 7 to 10 were brought up to date when the step was finished.

**Running it where others can reach it?** Do section 8 first.

## 1. What is worth protecting

| Asset | Why it matters |
| --- | --- |
| Accounts: password hashes and sessions | someone signed in as you sees everything of yours |
| Each person's documents, quizzes, levels, messages | private study material |
| The Anthropic API key, when AI answers are on | every call costs the owner money |
| The computer running the backend | the coding sandbox runs code on it |
| Availability | one request should not be able to stop the server for everyone |

## 2. Who might attack

| Attacker | What they can do |
| --- | --- |
| A visitor who can reach the server, with no account | guess passwords, create accounts, send huge or endless requests |
| A signed-in account that means harm, or was taken over | try to read others' data, upload hostile files, spend the AI budget, run code |
| A web page you open while signed in | make your browser send requests with your cookie (forgery), or put the app in a frame |
| A hostile file | exploit the PDF reader, exhaust memory or time, carry instructions aimed at the language model |
| Someone with a copy of the database | recover passwords or reuse sessions |

Out of scope: someone who already controls the computer or the operating system account, and physical access.

## 3. What was already in place before 0.27.0

- Passwords hashed with scrypt; constant-time comparison; the same answer for an unknown email and a wrong password.
- Session cookie is `HttpOnly`, `SameSite=Lax`; the database holds only the token's SHA-256.
- Every private route filters by the signed-in owner (two-user leak tests); owner-only routes are checked.
- All database queries go through SQLAlchemy with bound parameters; React escapes what it shows, and no raw HTML is set.
- Sign-in redirects only to paths inside the app; CSV export neutralises spreadsheet formulas.
- Code execution and AI answers are both off until the owner turns them on.

## 4. Gaps found (from reading the code, 2026-12-26)

| # | Gap | What it allows |
| --- | --- | --- |
| G1 | Uploads have no size limit, are read whole into memory, are not checked to be PDFs, and are processed on the server's main loop | one upload can use up memory or stall every other request |
| G2 | No request body has a size limit, and bodies are read before sign-in is checked | a visitor can exhaust memory |
| G3 | A failed upload shows the raw exception text | server paths and internals leak |
| G4 | Pinned packages have published advisories, including the PDF reader and the request parser | known attacks on the code that reads untrusted input |
| G5 | No rate limit anywhere | password spraying, account flooding, and (with AI on) every new account brings a new daily AI allowance |
| G6 | Five wrong passwords lock an account | anyone who knows your email can keep you out |
| G7 | With the sandbox on, any account can run code on the server | registering is enough to run code as you |
| G8 | `docker-compose.yml` publishes PostgreSQL on every network interface with a known password | anyone on your network can read the database |
| G9 | No check of where a changing request came from | another page on the same site (any port on `localhost`) can forge requests |
| G10 | No security headers | answers with private data may be cached; pages can be framed |
| G11 | Nothing about failed sign-ins or refusals is logged | an attack leaves no trace |
| G12 | Passwords of 8 characters are accepted, common ones included | guessable passwords |
| G13 | Several request fields are unbounded | very expensive queries, or errors |
| G14 | Any `Host` header is accepted | a hostile domain pointed at your machine can talk to the API (DNS rebinding) |
| G15 | Nothing stops an unsafe configuration on a real server | insecure cookie, wildcard origin, default database password |

## 5. Requirements

Each is a rule the server enforces, not only the page. "SR" numbers are used in tests and in the log.

### Who may do what
- **SR-1** Every private route requires a session and filters by its owner. (kept)
- **SR-2** Running code requires an owner account, as well as the server switch.
- **SR-3** The owner can close registration (`ALLOW_REGISTRATION=false`). The very first account can still be created.

### Passwords and sessions
- **SR-4** A new password is 12 to 128 characters, is not a common one, is not one short pattern repeated or a plain
  run, and is not your email address or name. No composition rules. Existing passwords keep working.
- **SR-5** One address may get one account's password wrong 5 times in 15 minutes, and may try to sign in 30 times in
  5 minutes. An account locks for 15 minutes only after 20 wrong passwords in a row (was 5), so one source cannot
  quickly lock its owner out. The same 5-in-15-minutes rule covers the "current password" box.
- **SR-6** An account has at most 10 signed-in sessions; the oldest ends first.

### Requests
- **SR-7** A request body over 1 MiB is refused; the upload route allows one PDF of at most 20 MiB, and about 1 MiB
  more for the whole request.
- **SR-8** A changing request (POST, PUT, PATCH, DELETE) that a browser marks as coming from another origin is refused,
  unless that origin is listed in `CORS_ORIGINS`.
- **SR-9** Only the host names in `ALLOWED_HOSTS` are answered.
- **SR-10** Limits per address: 600 requests a minute; 10 new accounts an hour. Per account: 20 uploads per 10 minutes;
  60 searches, study, tutor or assistant requests a minute; 10 question generations or evaluations per 10 minutes;
  20 code runs a minute.
- **SR-11** Every text and list field has a maximum, and every count a range.

### Files
- **SR-12** An upload must be named `.pdf`, start as a PDF does, belong to an existing course and week, and stay within
  500 pages and 2,000,000 characters of text. An account holds at most 100 documents.
- **SR-13** A file name is cleaned and cut to what the database holds. The stored name is random.
- **SR-14** A failure says what the person can do about it; details go to the server log only.

### Money
- **SR-15** AI requests are limited per account per day (50) and for the whole server per day (200).

### Answers and configuration
- **SR-16** Every answer carries `nosniff`, a no-framing rule and a referrer rule; API answers are not cached and may
  load nothing. The built front end has a Content-Security-Policy that allows only its own files.
- **SR-17** With `ENVIRONMENT=production` the server refuses to start unless the cookie is `Secure`, origins are
  `https`, the database password is not the sample one, and code execution is off. A `*` origin is refused always.
  The API documentation pages are off in production.
- **SR-18** The sample database listens on this computer only, and its password can be set from the environment.

### Knowing and keeping up
- **SR-19** Refused sign-ins, locks, limits, refused requests, password changes and owner actions are logged, with
  account numbers and addresses, never passwords, tokens or email addresses.
- **SR-20** Dependencies with published advisories are upgraded, or listed here with the reason. A script repeats the
  check.

## 6. Choices compared

| Question | Options | Chosen, and why |
| --- | --- | --- |
| Stop forged requests | `SameSite` cookie alone; a CSRF token in every form; checking `Sec-Fetch-Site` and `Origin` | **Headers check** plus the cookie. OWASP calls `Sec-Fetch-Site` the primary signal, with `Origin` as the required fallback, and says `SameSite` alone does not replace a defence. No front-end change and nothing stored. A token is stronger against very old browsers |
| Rate limiting | counters in the server's memory; a library (`slowapi`); Redis; the reverse proxy | **In memory**: no new dependency and right for one server process. Counts reset on restart and are not shared between processes. A proxy limit is worth adding on a real server |
| Lockout | by account only; by address only; both | **Both.** OWASP ties the counter to the account and warns it can be used to lock people out; the address limit is met long before the account one |
| Password rules | composition rules; long minimum and blocklist; asking a breach service | **Minimum 12 and a built-in list.** NIST 800-63B-4 and OWASP treat under 15 characters as weak without a second factor, so 12 is a compromise: change `MIN_LENGTH` to 15 to follow them. A breach service would send data off the machine |
| Body size limit | per route; one layer in front of every route; the proxy | **One layer**, so a new route is covered without anyone remembering it |
| Hostile PDFs | parse in the server with limits; parse in a child process with a timeout; a container | **Limits, on an upgraded reader**, off the main loop. A child process would contain a hang better and is the next step if it matters |
| Code execution | the current child process; a container; off for everyone | **Owner only, still off by default.** A locked-down container needs Docker, which does not run here |
| Password hashing | scrypt; Argon2id | **scrypt** (kept): Argon2id needs a new package |

## 7. What is still not covered

- **No second factor, no password reset by email, no email check.** Registering tells you whether an email is taken.
- **HTTPS is not provided by the app.** A real server needs a proxy that does, and `SESSION_COOKIE_SECURE=true`.
- **The first account to register becomes the owner.** Create yours before anyone else can reach a new server.
- **The coding sandbox is not a security boundary.** An owner's code runs as the server's user.
- **On PostgreSQL the server-wide AI limit can be passed by the few requests arriving at the same moment.**
- **Rate limits are per process** and forgotten on restart. Behind a proxy, the proxy must pass the real address and
  uvicorn must be told to trust it (`--forwarded-allow-ips`).
- **A single hostile PDF page could still keep one worker busy.** Page and size limits narrow this; they do not end it.
- **An upload is received before the sign-in is checked,** because the framework reads the form first. It is bounded by
  the size limit and the per-address request limit, held in a temporary file and thrown away.
- **A file far over the limit is cut off while it is still being sent,** so the browser may get no answer. The app then
  words the size message itself.
- **The Content-Security-Policy is written into the build only.** The development server has none, and whatever serves
  `dist/` must send the no-framing header itself.
- **Prompt injection cannot be fully prevented.** The model has no tools, is told to treat passages as material, its
  answer is shown as plain text, and only your own documents reach it.
- **No encryption of documents or the database at rest.**
- **Not verified:** PostgreSQL, and any penetration test by another person.

## 8. Before anyone else can reach the server

1. Create your own account first: it becomes the owner.
2. Set in `backend/.env`:

   | Setting | Value | Why |
   | --- | --- | --- |
   | `ENVIRONMENT` | `production` | the server then refuses the unsafe settings in SR-17 |
   | `ALLOWED_HOSTS` | your site's name | SR-9 |
   | `CORS_ORIGINS` | your site's `https://` address | SR-8 |
   | `SESSION_COOKIE_SECURE` | `true` | the cookie is never sent without HTTPS |
   | `ALLOW_REGISTRATION` | `false` once everyone has an account | SR-3 |
   | `CODE_EXECUTION_ENABLED` | `false` | the sandbox is not a boundary |
   | `DATABASE_URL` | your own password | the sample one is public |

3. Put a proxy in front that provides HTTPS, limits request size and rate, sends `X-Frame-Options: DENY` for the built
   files, keeps the `Host` header the visitor used, and passes on the visitor's real address (then start uvicorn with
   `--forwarded-allow-ips`).
4. Run `python scripts/check_dependencies.py` in `backend/` and `npm audit` in `frontend/` now and then.
5. Keep backups of the database and `backend/storage/`, somewhere only you can read.

**Upgrading from 0.26.0:** run `pip install -r requirements.txt` and `npm install` again. Nothing in the database
changes. New passwords need 12 characters (old ones keep working), only owners can run code, and if you open the app
from another computer you must add that host name to `ALLOWED_HOSTS`.

## 9. Dependencies (SR-20)

Upgraded in `0.27.0`: FastAPI, Starlette, pypdf, python-multipart, python-dotenv, Pillow, certifi, filelock and Axios.
FastAPI stays at `0.141`, because `0.142` adds a telemetry package.

`npm audit` reports nothing. The OSV check reports 16 advisories that are accepted, each listed with its reason in
[`backend/scripts/check_dependencies.py`](../backend/scripts/check_dependencies.py). The reasons come from reading what
each advisory needs, not from trying the attack:

| Package | Advisories | Why it does not reach this app |
| --- | --- | --- |
| transformers 4 | 12 | features the app never calls; it loads one fixed embedding model |
| sentence-transformers 3 | 2 | needs someone who can already write files on the server |
| Pillow | 1 | `ImageMath`, which nothing here calls; no fix yet |
| setuptools | 1 | installs packages; the running app does not use it |

Moving to `transformers` 5 and `sentence-transformers` 5 would clear most of them. It was left out because the real
embedding model has not been tested against them.

## 10. What was checked, and how

| Requirement | How |
| --- | --- |
| SR-1 | `tests/integration/test_private_routes.py`: every route refuses a visitor, and a count so that none is skipped |
| SR-2 to SR-15, SR-19 | `tests/integration/test_security.py` over HTTP, `tests/unit/test_security_parts.py`, `test_password_service.py` |
| SR-16 | headers by test; the front end's policy in a browser, on the built app: no violations on any page, and an added inline script and a request to another site were both blocked |
| SR-17 | unit tests of the configuration check |
| SR-18 | `docker compose config` shows the port bound to `127.0.0.1`; the database itself was not started |
| SR-20 | the two commands above |

**Fault injection:** in a throwaway copy of the backend, 17 defences were broken one at a time. The first run showed
four that no test noticed (the per-address request limit, the password-change limit and both request size checks).
Tests were added, and all 17 are now caught.

**In a browser,** against the real API on SQLite: sign-in, a real PDF upload on the new reader, refusals for a text
file and for oversized files, and a request forged from another port, which was refused and left the session signed in.

## Sources

- [OWASP Top 10:2025](https://top10.owasp.org/2025/)
- OWASP cheat sheets: [CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html),
  [authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html),
  [HTTP headers](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html),
  [file upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [NIST SP 800-63B-4 password rules](https://passwork.pro/blog/nist-password-guidelines-2026-what-sp-800-63b-4-requires/)
  (read in a summary, not the standard itself)
- [OWASP Top 10 for LLM applications 2025](https://www.hackerone.com/blog/owasp-top-10-llms-2025-how-genai-risks-are-evolving)
  (summary)
- [OSV vulnerability database](https://osv.dev/)
