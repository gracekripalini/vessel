# Vessel

A private, browser-based tool for teachers to discover and track each child's strengths—especially the ones that bring joy, not just competence.

Instead of forcing a single fit, Vessel helps you notice what children are naturally drawn to, what makes them come alive, and how to support them from that starting point.

## Features

- **Encrypted local storage** — Child profiles and follow-ups are encrypted with AES-256 (PBKDF2 key derivation) and stored in the browser. No backend or account required.
- **Child profiles** — Track name, grade, notes, and a history of follow-ups per child.
- **Observation workflow** — Guided prompts (e.g. when they lose track of time, what they choose on their own) plus activity notes from choice tasks and “best part of your day” moments.
- **Strength suggestions** — Keyword-based suggestions (curiosity, deep focus, creativity, etc.) you can accept, adjust, or extend with custom strengths.
- **Joy check** — Separate “good at it” from “lights up for it” by confirming which strengths actually make the child happy.
- **Prompt Lab** — Starter scenarios to try the workflow before using real classroom observations.
- **Parent sharing** — Generate a one-time link (expiry + view limit) so parents see confirmed strengths and recent joyful moments—without clinical labels or diagnosis language.

## Privacy

- Data stays on **your device** in `localStorage`.
- Use the **same URL** (host + port, e.g. `http://localhost:5173`) and the **same password** each time, or saved data will not unlock.
- Parent links encode a snapshot in the URL; view counts are tracked locally for the one-time link behavior.

## Getting started

**Requirements:** Node.js 18+ and npm

```bash
git clone <your-repo-url>
cd wine
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173), set a teacher password, and unlock the app.

### Scripts

| Command           | Description                    |
| ----------------- | ------------------------------ |
| `npm run dev`     | Start dev server (port 5173)   |
| `npm run build`   | Production build to `dist/`    |
| `npm run preview` | Preview the production build   |
| `npm run lint`    | Run ESLint                     |

## Tech stack

- [React](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Vite](https://vite.dev/)
- Web Crypto API (AES-GCM, PBKDF2)

## What Vessel is not

- Not a medical or diagnostic tool
- Not multi-device cloud sync (local-first by design)
- Not a replacement for professional assessment or safeguarding processes

## Hosting (optional)

Pushing this repo to GitHub only stores the **source code**. To share a live URL with others, deploy the built app (`npm run build`) to a static host (e.g. Vercel, Netlify, or GitHub Pages). Each user's encrypted data still lives in their own browser unless you add a backend later.

## License

Private project — add a license here if you plan to open-source it.
