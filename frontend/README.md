# StudyForge front end

The web app of [StudyForge](../README.md): React 19, TypeScript, Vite, React Router, Tailwind CSS v4, lucide-react and
Axios. It talks to the FastAPI backend under `/api`.

How the pages work, the design system, motion and interaction rules are in
[docs/frontend.md](../docs/frontend.md). This file is only how to run, check and change it.

## Run it

You need Node `22.22.2` or newer in the 22 line, `24.15` or newer in the 24 line, or 26 and later (the test tools ask
for that), and the [backend](../docs/backend.md#local-setup) running on port 8000.

```bash
npm install
npm run dev          # http://localhost:5173, sends /api to http://localhost:8000
```

No `.env` file is needed. Open the app as `localhost` or `127.0.0.1`: the backend answers only the host names in its
`ALLOWED_HOSTS`; the proxy passes on the `Host` the browser used, so add this computer's address there before using
`npm run dev -- --host`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | development server with hot reload |
| `npm run build` | type check, then the production build in `dist/` |
| `npm run preview` | serve `dist/` on port 4173, with the security headers |
| `npm test` | all tests once (Vitest and Testing Library; no backend or browser needed) |
| `npm run test:watch` | tests again on every change |
| `npm run lint` | oxlint; the project is free of warnings |
| `npx tsc -b` | type check only |
| `npm audit` | known advisories in the packages |

## Where things are

```text
src/
├── App.tsx      route table
├── auth/        sign-in state and the gate in front of private pages
├── pages/       one folder per page
├── components/  shared pieces, by area (layout, ui, quiz, skills, ...)
├── services/    one typed module per area of the API; api.ts holds the axios instance
├── types/       mirrors of the backend's schemas
├── lib/         plain functions and shared hooks
├── hooks/       useTimer, useTheme, usePageNavigate
├── test/        whole-app tests and guards (accessibility, contrast, motion, dark mode)
└── index.css    colours, dark mode and motion
csp.ts           the Content-Security-Policy written into the build
vite.config.ts   dev proxy, preview headers, test settings
```

## Security in the front end

The server decides everything; the app only explains. See [docs/security.md](../docs/security.md).

- The session is a cookie that scripts cannot read. The app stores no token.
- React escapes what it shows. No raw HTML is set anywhere.
- The build carries a Content-Security-Policy that allows only the app's own files, plus the one inline theme script in
  `index.html`, named by its hash. **A new inline script, outside font, image or API address will be blocked** in the
  built app (not in `npm run dev`): change `csp.ts` if you mean to add one.
- `npm run preview` is for looking at the build. Whatever serves `dist/` on a real server must send `X-Frame-Options:
  DENY` or `frame-ancestors 'none'` itself, because a policy written in the page cannot forbid framing.

## Rules for changes

- A test sits next to what it tests; API modules are mocked with `vi.mock`.
- A new page needs a name, one level-1 heading, and a failed state with "Try again" (`test/everyPage.test.tsx` checks).
- Follow the interaction rules in [docs/frontend.md](../docs/frontend.md#interaction-rules-0231) before adding a dialog
  or navigating after a request.
