# Roadie

A learning website that runs on your computer. Pick a [roadmap.sh](https://roadmap.sh) roadmap and an AI tutor teaches it in short stops, tests you, and tells you whether to move on or review first.

## Start it

You need [Node](https://nodejs.org) 22.13 or newer and your own Claude account or API key. **[AI_SETUP.md](AI_SETUP.md) shows how to connect it.** Nobody else's account is included.

1. On the GitHub page choose **Code**, then **Download ZIP**, and unzip it.
2. Open the folder and double-click the file for your computer:
   - **Mac**: `Start-Mac.command`
   - **Windows**: `Start-Windows.bat`

It installs what it needs the first time, starts Roadie, and opens it in your browser. Keep the window open while you learn; close it to stop.

**If your computer blocks the file**, that's its normal warning for downloaded scripts. Both are short text files you can read first.

- **Mac**: try to open it once, then go to System Settings > Privacy & Security, scroll down and choose **Open Anyway**.
- **Windows**: choose **More info**, then **Run anyway**.

### Or use a terminal

```sh
git clone "<repository-url>" teaching-agent
cd teaching-agent
npm install
npm run dev
```

Open http://localhost:5173. For the faster built version: `npm run build`, then `npm start`, and open http://localhost:8787.

## How it works

- **Roadmaps**: AI Engineer, Machine Learning, Backend, AI and Data Scientist, Data Engineer, Full Stack, Forward Deployed Engineer, API Design, AI Agents. Each is downloaded the first time you open it.
- **Lessons** are written the first time you open a topic, then saved. An idea shared by several roadmaps (JWT, embeddings, Git...) is taught once, and your progress on it counts everywhere. "Go deeper" writes an in-depth version.
- **Tests** mix nine question types and add questions only where you were shaky. JavaScript and Python answers run in your browser. Results are advice: you can always move on. Press 1 to 4 to answer, Enter to continue.
- **Reviews** are written from your actual mistakes. Ideas come back 1, 3, 7, 16, 35 and 90 days later while you keep remembering them.
- **Mini projects** come after every four stops.

Voice answers use your browser's speech recognition (Chrome, Edge, Safari). Chrome sends the audio to Google to transcribe it. You can always type instead.

## Your data

Everything is in `data/tutor.db`. Back up that file to keep your progress; delete it to start over completely. It is not committed to git.

To start over on just one roadmap, open its map and choose **Reset**. For a single stop, click the stop, then **Reset this stop**. Lessons already written are kept, and so are ideas you were tested on elsewhere.

## The tutor

It uses Claude Sonnet 5.6 at low effort with your own Claude account, so it counts toward your plan's limits or is billed to your API key. Change the model in Settings; the effort is set in `server/ai.ts`.

## Before hosting this for other people

- **Claude**: a Claude subscription is for your own use only, so a hosted version needs an API key.
- **Accounts**: every progress table already has a `user_id`. Return the signed-in user from `userOf` in `server/app.ts`, and replace the localhost-only check there.
- **roadmap.sh**: its license allows personal use only. Get permission before publishing its content.

## Checks

```sh
npm test
npm run typecheck
```
