/**
 * db.js — a tiny JSON-file "database" for the Spotify clone backend.
 *
 * Why a JSON file instead of a real SQL database?
 * It keeps setup to just `npm install` — no native compilers, no
 * separate database server to install/run. Everything lives in
 * server/data/db.json and is safe to read, edit, or delete directly.
 *
 * If you outgrow this (e.g. many concurrent users), swap the
 * read()/write() functions below for a real client — Postgres,
 * MySQL, or SQLite (better-sqlite3) — and keep every route in
 * server.js exactly as-is, since they only call the functions
 * exported from this file.
 */

const fs = require("fs");
const path = require("path");

const DB_PATH = path.join(__dirname, "data", "db.json");

const DEFAULT_DB = {
  songs: [],
  playlists: [
    { id: "liked-songs", name: "Liked Songs", songIds: [], isSystem: true }
  ],
  likes: []
};

function ensureDB() {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
  }
}

function read() {
  ensureDB();
  return JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
}

function write(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

/* ---------------- SONGS ---------------- */
function getSongs() {
  return read().songs;
}

function addSong(song) {
  const db = read();
  db.songs.push(song);
  write(db);
  return song;
}

function deleteSong(id) {
  const db = read();
  const song = db.songs.find(s => s.id === id);
  db.songs = db.songs.filter(s => s.id !== id);
  db.likes = db.likes.filter(likeId => likeId !== id);
  db.playlists.forEach(p => { p.songIds = p.songIds.filter(sid => sid !== id); });
  write(db);
  return song;
}

/* ---------------- PLAYLISTS ---------------- */
function getPlaylists() {
  return read().playlists;
}

function addPlaylist(playlist) {
  const db = read();
  db.playlists.push(playlist);
  write(db);
  return playlist;
}

function deletePlaylist(id) {
  const db = read();
  db.playlists = db.playlists.filter(p => p.id !== id || p.isSystem);
  write(db);
}

function addSongToPlaylist(playlistId, songId) {
  const db = read();
  const playlist = db.playlists.find(p => p.id === playlistId);
  if (!playlist) return null;
  if (!playlist.songIds.includes(songId)) playlist.songIds.push(songId);
  write(db);
  return playlist;
}

function removeSongFromPlaylist(playlistId, songId) {
  const db = read();
  const playlist = db.playlists.find(p => p.id === playlistId);
  if (!playlist) return null;
  playlist.songIds = playlist.songIds.filter(id => id !== songId);
  write(db);
  return playlist;
}

/* ---------------- LIKES ---------------- */
function getLikes() {
  return read().likes;
}

function likeSong(songId) {
  const db = read();
  if (!db.likes.includes(songId)) db.likes.push(songId);
  const liked = db.playlists.find(p => p.id === "liked-songs");
  if (liked && !liked.songIds.includes(songId)) liked.songIds.push(songId);
  write(db);
  return db.likes;
}

function unlikeSong(songId) {
  const db = read();
  db.likes = db.likes.filter(id => id !== songId);
  const liked = db.playlists.find(p => p.id === "liked-songs");
  if (liked) liked.songIds = liked.songIds.filter(id => id !== songId);
  write(db);
  return db.likes;
}

module.exports = {
  getSongs, addSong, deleteSong,
  getPlaylists, addPlaylist, deletePlaylist, addSongToPlaylist, removeSongFromPlaylist,
  getLikes, likeSong, unlikeSong
};
