/**
 * server.js — backend for the Spotify clone.
 *
 * Run with:  npm install   then   npm start
 * Serves the frontend AND the API on http://localhost:3000
 *
 * API:
 *   GET    /api/songs                          list all songs
 *   POST   /api/songs                           upload a new song (multipart/form-data)
 *   DELETE /api/songs/:id                        delete a song
 *
 *   GET    /api/playlists                        list all playlists
 *   POST   /api/playlists                        create a playlist          { name }
 *   DELETE /api/playlists/:id                     delete a playlist
 *   POST   /api/playlists/:id/songs               add a song to a playlist  { songId }
 *   DELETE /api/playlists/:id/songs/:songId        remove a song from a playlist
 *
 *   GET    /api/likes                            list liked song ids
 *   POST   /api/likes/:songId                     like a song
 *   DELETE /api/likes/:songId                     unlike a song
 */

const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, ".."); // project root, one level up from /server
const SONGS_DIR = path.join(ROOT, "songs");
const IMAGES_DIR = path.join(ROOT, "images");

fs.mkdirSync(SONGS_DIR, { recursive: true });
fs.mkdirSync(IMAGES_DIR, { recursive: true });

app.use(express.json());
app.use(express.static(ROOT)); // serves index.html, style.css, script.js, /songs, /images

/* ---------------- FILE UPLOAD CONFIG ---------------- */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, file.fieldname === "cover" ? IMAGES_DIR : SONGS_DIR);
  },
  filename: (req, file, cb) => {
    const id = crypto.randomUUID();
    const ext = path.extname(file.originalname);
    cb(null, `${id}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB per file
  fileFilter: (req, file, cb) => {
    if (file.fieldname === "audio" && !file.mimetype.startsWith("audio/")) {
      return cb(new Error("Audio file must be an audio format (mp3, wav, ogg, m4a)."));
    }
    if (file.fieldname === "cover" && !file.mimetype.startsWith("image/")) {
      return cb(new Error("Cover file must be an image."));
    }
    cb(null, true);
  }
});

/* ---------------- SONGS ---------------- */
app.get("/api/songs", (req, res) => {
  res.json(db.getSongs());
});

app.post("/api/songs", upload.fields([{ name: "audio", maxCount: 1 }, { name: "cover", maxCount: 1 }]), (req, res) => {
  const { title, artist, album } = req.body;
  const audioFile = req.files?.audio?.[0];
  const coverFile = req.files?.cover?.[0];

  if (!title || !artist) {
    return res.status(400).json({ error: "title and artist are required." });
  }
  if (!audioFile) {
    return res.status(400).json({ error: "An audio file is required." });
  }

  const song = {
    id: crypto.randomUUID(),
    title,
    artist,
    album: album || "Single",
    src: `/songs/${audioFile.filename}`,
    cover: coverFile ? `/images/${coverFile.filename}` : "/images/cover-placeholder.svg",
    createdAt: Date.now()
  };

  db.addSong(song);
  res.status(201).json(song);
});

app.delete("/api/songs/:id", (req, res) => {
  const song = db.deleteSong(req.params.id);
  if (!song) return res.status(404).json({ error: "Song not found." });

  // best-effort cleanup of the uploaded files
  [song.src, song.cover].forEach(relPath => {
    if (!relPath || relPath.includes("cover-placeholder")) return;
    const filePath = path.join(ROOT, relPath);
    fs.unlink(filePath, () => {});
  });

  res.status(204).end();
});

/* ---------------- PLAYLISTS ---------------- */
app.get("/api/playlists", (req, res) => {
  res.json(db.getPlaylists());
});

app.post("/api/playlists", (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: "Playlist name is required." });

  const playlist = { id: crypto.randomUUID(), name: name.trim(), songIds: [], isSystem: false };
  db.addPlaylist(playlist);
  res.status(201).json(playlist);
});

app.delete("/api/playlists/:id", (req, res) => {
  db.deletePlaylist(req.params.id);
  res.status(204).end();
});

app.post("/api/playlists/:id/songs", (req, res) => {
  const { songId } = req.body;
  if (!songId) return res.status(400).json({ error: "songId is required." });
  const playlist = db.addSongToPlaylist(req.params.id, songId);
  if (!playlist) return res.status(404).json({ error: "Playlist not found." });
  res.json(playlist);
});

app.delete("/api/playlists/:id/songs/:songId", (req, res) => {
  const playlist = db.removeSongFromPlaylist(req.params.id, req.params.songId);
  if (!playlist) return res.status(404).json({ error: "Playlist not found." });
  res.json(playlist);
});

/* ---------------- LIKES ---------------- */
app.get("/api/likes", (req, res) => {
  res.json(db.getLikes());
});

app.post("/api/likes/:songId", (req, res) => {
  res.json(db.likeSong(req.params.songId));
});

app.delete("/api/likes/:songId", (req, res) => {
  res.json(db.unlikeSong(req.params.songId));
});

/* ---------------- ERROR HANDLING ---------------- */
app.use((err, req, res, next) => {
  console.error(err);
  res.status(400).json({ error: err.message || "Something went wrong." });
});

app.listen(PORT, () => {
  console.log(`Sonora backend running at http://localhost:${PORT}`);
});
