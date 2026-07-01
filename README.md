# Sonora — Spotify-style music player, now with a real backend

A music player with a Node.js/Express backend. Songs, playlists, and likes
are all persisted server-side (no more editing JS files by hand) and you
can upload new songs straight from the browser.

## Project structure

```
spotify-clone/
├── index.html          → page structure
├── style.css            → styling
├── script.js             → frontend logic — talks to the API, no hardcoded songs
├── songs/                → uploaded audio files live here
├── images/                → uploaded cover art lives here
└── server/
    ├── server.js          → Express app + REST API + file uploads
    ├── db.js               → JSON-file data layer (songs/playlists/likes)
    ├── package.json
    └── data/db.json         → the actual data (safe to inspect or reset)
```

## Running it

```bash
cd spotify-clone/server
npm install
npm start
```

Then open **http://localhost:3000** — the backend serves the frontend
files itself, so there's only one thing to run.

## Adding songs (now from the browser)

1. Click **"Add a song"** in the sidebar.
2. Fill in title, artist, and (optionally) album.
3. Choose an audio file (mp3/wav/ogg/m4a) and, optionally, a cover image.
4. Click **Upload** — the file is saved into `/songs`, a database entry is
   created, and the song shows up immediately everywhere in the UI.

You can still drop files into `/songs` manually if you prefer, but they
won't appear in the app until they're registered — uploading through the
UI does both steps for you.

**Copyright note:** only upload music you own, that's royalty-free, or
that you have the rights to use.

## Playlists & likes

- Click the **+** next to "Your Library" to create a playlist.
- Hover a song row and click the **+** icon to add it to a playlist.
- Click the **heart** icon (on a row or in the now-playing bar) to like a
  song — liked songs collect in the built-in "Liked Songs" playlist.
- Click a playlist in the sidebar to filter the song list to just that
  playlist; click **Home** to go back to everything.

## API reference

| Method | Path | Body | Purpose |
|---|---|---|---|
| GET | `/api/songs` | — | list all songs |
| POST | `/api/songs` | multipart: `title`, `artist`, `album`, `audio` (file), `cover` (file, optional) | upload a song |
| DELETE | `/api/songs/:id` | — | delete a song (and its files) |
| GET | `/api/playlists` | — | list all playlists |
| POST | `/api/playlists` | `{ name }` | create a playlist |
| DELETE | `/api/playlists/:id` | — | delete a playlist |
| POST | `/api/playlists/:id/songs` | `{ songId }` | add a song to a playlist |
| DELETE | `/api/playlists/:id/songs/:songId` | — | remove a song from a playlist |
| GET | `/api/likes` | — | list liked song ids |
| POST | `/api/likes/:songId` | — | like a song |
| DELETE | `/api/likes/:songId` | — | unlike a song |

## About the "database"

`server/data/db.json` is a plain JSON file, read and written by
`server/db.js`. It's not a real SQL database — there's no separate
database server to install, which keeps setup to just `npm install`.
This is fine for personal use and small-scale testing, but a JSON file
isn't built for concurrent writers or large datasets.

If you want to graduate to a real database:
- **SQLite** (via `better-sqlite3`) is the closest drop-in — same
  single-file simplicity, real SQL and indexing.
- **Postgres/MySQL** if you eventually need multiple users hitting the
  backend at once.

Because every route in `server.js` only calls functions exported from
`db.js` (`getSongs`, `addSong`, `likeSong`, etc.), you can swap the
internals of `db.js` for a real database client without touching
`server.js` or the frontend at all.

## Resetting your data

Stop the server and either delete `server/data/db.json` (it'll be
recreated empty on next start) or edit it directly — it's just JSON.
Don't forget to also delete any orphaned files in `/songs` and `/images`
if you do this by hand.

## Known limitations

- No authentication — anyone who can reach the server can upload, delete,
  or edit anything. Fine for local/personal use; add auth before deploying
  publicly.
- No file-type validation beyond MIME type — a malicious file with a
  spoofed `Content-Type` could get through. Don't expose this to the
  public internet as-is.
- Song duration isn't read from the audio file yet — the player still
  determines duration client-side once a track loads.
