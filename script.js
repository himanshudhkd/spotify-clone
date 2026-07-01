/* ============================================================
   SONORA — frontend for the Spotify-style music player
   ============================================================
   This file no longer stores songs/playlists in a hardcoded
   array. Everything is fetched from and saved to the backend
   in /server (songs, playlists, likes — all persisted to
   server/data/db.json, with audio/cover files stored in
   /songs and /images).

   Run the backend first:
     cd server && npm install && npm start
   Then open http://localhost:3000

   HOW TO ADD SONGS NOW: use the "Add a song" button in the
   sidebar — it uploads the audio file to the server and saves
   the song into the database. No code editing required.
   ============================================================ */

const API = "/api";

/* ---------------- STATE ---------------- */
let songs = [];
let playlists = [];
let likedIds = new Set();
let currentIndex = -1;
let isPlaying = false;
let isShuffled = false;
let isRepeating = false;
let activePlaylistId = null; // null = show all songs

/* ---------------- DOM ---------------- */
const audio = document.getElementById("audio-player");
const playBtn = document.getElementById("play-btn");
const playIcon = document.getElementById("play-icon");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");
const shuffleBtn = document.getElementById("shuffle-btn");
const repeatBtn = document.getElementById("repeat-btn");
const seekBar = document.getElementById("seek-bar");
const volumeBar = document.getElementById("volume-bar");
const currentTimeEl = document.getElementById("current-time");
const durationTimeEl = document.getElementById("duration-time");
const npCover = document.getElementById("np-cover");
const npTitle = document.getElementById("np-title");
const npArtist = document.getElementById("np-artist");
const searchInput = document.getElementById("search-input");
const trackTable = document.getElementById("track-table");
const songCards = document.getElementById("song-cards");
const quickGrid = document.getElementById("quick-grid");
const playlistList = document.getElementById("playlist-list");
const navItems = document.querySelectorAll(".nav-item");
const likeBtn = document.getElementById("like-btn");
const backBtn = document.querySelector(".nav-arrows button[aria-label='back']");
const forwardBtn = document.querySelector(".nav-arrows button[aria-label='forward']");
const mainEl = document.querySelector(".main");
const newPlaylistBtn = document.getElementById("new-playlist-btn");
const uploadToggleBtn = document.getElementById("upload-toggle-btn");
const uploadForm = document.getElementById("upload-form");
const uploadCancelBtn = document.getElementById("upload-cancel-btn");
const uploadStatus = document.getElementById("upload-status");

/* ---------------- API HELPERS ---------------- */
async function apiGet(path) {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`GET ${path} failed`);
  return res.json();
}
async function apiPost(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error((await res.json()).error || `POST ${path} failed`);
  return res.json();
}
async function apiDelete(path) {
  const res = await fetch(`${API}${path}`, { method: "DELETE" });
  if (!res.ok && res.status !== 204) throw new Error(`DELETE ${path} failed`);
}

/* ---------------- LOAD DATA ---------------- */
async function loadAll() {
  try {
    const [songsRes, playlistsRes, likesRes] = await Promise.all([
      apiGet("/songs"),
      apiGet("/playlists"),
      apiGet("/likes")
    ]);
    songs = songsRes;
    playlists = playlistsRes;
    likedIds = new Set(likesRes);
    renderEverything();
  } catch (err) {
    console.error(err);
    trackTable.innerHTML = `<div class="track-row track-row--head"><span colspan="4">Couldn't reach the backend. Is the server running? (cd server && npm start)</span></div>`;
  }
}

function renderEverything() {
  renderQuickGrid();
  renderCards();
  renderTable(searchInput.value, activePlaylistId);
  renderPlaylists();
  updateNowPlayingLikeState();
}

/* ---------------- RENDER ---------------- */
function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function currentSongList() {
  if (!activePlaylistId) return songs;
  const playlist = playlists.find(p => p.id === activePlaylistId);
  if (!playlist) return songs;
  return songs.filter(s => playlist.songIds.includes(s.id));
}

function renderQuickGrid() {
  const list = songs.slice(0, 6);
  quickGrid.innerHTML = list.length
    ? list.map(song => `
      <div class="quick-item" data-id="${song.id}">
        <img src="${song.cover}" alt="">
        <span>${escapeHtml(song.title)}</span>
      </div>
    `).join("")
    : `<div class="quick-item" style="cursor:default;"><span>No songs yet — add one from the sidebar</span></div>`;

  quickGrid.querySelectorAll(".quick-item[data-id]").forEach(el => {
    el.addEventListener("click", () => loadAndPlayById(el.dataset.id));
  });
}

function renderCards() {
  songCards.innerHTML = songs.map(song => `
    <div class="song-card" data-id="${song.id}">
      <img src="${song.cover}" alt="">
      <div class="card-title">${escapeHtml(song.title)}</div>
      <div class="card-artist">${escapeHtml(song.artist)}</div>
      <button class="card-play-btn" data-id="${song.id}" aria-label="Play ${escapeHtml(song.title)}">
        <svg viewBox="0 0 24 24" width="16" height="16"><path fill="#0a0a0a" d="M8 5v14l11-7z"/></svg>
      </button>
    </div>
  `).join("");
  songCards.querySelectorAll(".song-card, .card-play-btn").forEach(el => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      loadAndPlayById(el.dataset.id);
    });
  });
}

function renderTable(filter = "", playlistId = null) {
  activePlaylistId = playlistId;
  const list = currentSongList().filter(song =>
    song.title.toLowerCase().includes(filter.toLowerCase()) ||
    song.artist.toLowerCase().includes(filter.toLowerCase())
  );

  const headLabel = playlistId
    ? (playlists.find(p => p.id === playlistId)?.name || "Playlist")
    : null;

  const head = `
    <div class="track-row track-row--head">
      <span>#</span>
      <span>${headLabel ? escapeHtml(headLabel) : "Title"}</span>
      <span>Album</span>
      <span class="dur-col">Duration</span>
    </div>`;

  if (list.length === 0) {
    trackTable.innerHTML = head + `
      <div class="track-row" style="cursor:default;">
        <span></span>
        <span>${songs.length === 0 ? "No songs yet — use \u201cAdd a song\u201d in the sidebar" : "No songs match"}</span>
        <span></span><span></span>
      </div>`;
    return;
  }

  trackTable.innerHTML = head + list.map((song, i) => {
    const liked = likedIds.has(song.id);
    return `
    <div class="track-row ${song.id === currentSongId() ? "playing" : ""}" data-id="${song.id}">
      <span>${i + 1}</span>
      <span class="t-title-cell">
        <img src="${song.cover}" alt="">
        <span>
          <div class="t-title">${escapeHtml(song.title)}</div>
          <div class="t-artist">${escapeHtml(song.artist)}</div>
        </span>
      </span>
      <span>${escapeHtml(song.album)}</span>
      <span class="dur-col">
        <button class="t-action-btn like-toggle ${liked ? "active" : ""}" data-id="${song.id}" aria-label="Like">
          <svg viewBox="0 0 24 24" width="16" height="16"><path fill="${liked ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" d="M12 20.5s-8-4.9-8-11A5 5 0 0 1 12 6a5 5 0 0 1 8 3.5c0 6.1-8 11-8 11z"/></svg>
        </button>
        <button class="t-action-btn add-to-playlist-btn" data-id="${song.id}" aria-label="Add to playlist">
          <svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M14 10V4h-4v6H4v4h6v6h4v-6h6v-4z"/></svg>
        </button>
        <button class="t-action-btn delete-btn" data-id="${song.id}" aria-label="Delete song" title="Delete song">
          <svg viewBox="0 0 24 24" width="16" height="16"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>
        </button>
      </span>
    </div>`;
  }).join("");

  trackTable.querySelectorAll(".track-row[data-id]").forEach(row => {
    row.addEventListener("click", (e) => {
      if (e.target.closest(".t-action-btn")) return;
      loadAndPlayById(row.dataset.id);
    });
  });

  trackTable.querySelectorAll(".like-toggle").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await toggleLike(btn.dataset.id);
    });
  });

  trackTable.querySelectorAll(".add-to-playlist-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openPlaylistPopover(btn);
    });
  });

  trackTable.querySelectorAll(".delete-btn").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!confirm("Delete this song? This removes the file too.")) return;
      await apiDelete(`/songs/${btn.dataset.id}`);
      await loadAll();
    });
  });
}

function currentSongId() {
  return currentIndex >= 0 && songs[currentIndex] ? songs[currentIndex].id : null;
}

function renderPlaylists() {
  playlistList.innerHTML = playlists.map(p => `
    <li class="playlist-item ${p.id === activePlaylistId ? "selected" : ""}" data-id="${p.id}" tabindex="0">
      <span class="p-name">${escapeHtml(p.name)}</span>
      <span class="p-meta">Playlist • ${p.songIds.length} song${p.songIds.length === 1 ? "" : "s"}</span>
    </li>
  `).join("");

  playlistList.querySelectorAll(".playlist-item").forEach(el => {
    el.addEventListener("click", () => {
      navItems.forEach(n => n.classList.remove("active"));
      renderTable(searchInput.value, el.dataset.id);
      renderPlaylists();
      document.getElementById("track-table").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

function escapeHtml(str = "") {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/* ---------------- ADD TO PLAYLIST POPOVER ---------------- */
function closePopover() {
  document.querySelector(".t-playlist-popover")?.remove();
}

function openPlaylistPopover(btn) {
  closePopover();
  const songId = btn.dataset.id;
  const rect = btn.getBoundingClientRect();
  const pop = document.createElement("div");
  pop.className = "t-playlist-popover";
  pop.style.left = `${rect.left}px`;
  pop.style.top = `${rect.bottom + 6}px`;

  const userPlaylists = playlists.filter(p => !p.isSystem);
  pop.innerHTML = userPlaylists.length
    ? userPlaylists.map(p => `<button data-playlist-id="${p.id}">${escapeHtml(p.name)}</button>`).join("")
    : `<button disabled style="opacity:.5;cursor:default;">No playlists yet</button>`;

  document.body.appendChild(pop);

  pop.querySelectorAll("button[data-playlist-id]").forEach(pbtn => {
    pbtn.addEventListener("click", async () => {
      await apiPost(`/playlists/${pbtn.dataset.playlistId}/songs`, { songId });
      closePopover();
      await loadAll();
    });
  });

  setTimeout(() => document.addEventListener("click", closePopover, { once: true }), 0);
}

/* ---------------- LIKES ---------------- */
async function toggleLike(songId) {
  if (likedIds.has(songId)) {
    likedIds.delete(songId);
    await apiDelete(`/likes/${songId}`);
  } else {
    likedIds.add(songId);
    await apiPost(`/likes/${songId}`, {});
  }
  renderTable(searchInput.value, activePlaylistId);
  updateNowPlayingLikeState();
  await loadAll();
}

function updateNowPlayingLikeState() {
  const id = currentSongId();
  const liked = id && likedIds.has(id);
  const path = likeBtn.querySelector("path");
  path.setAttribute("fill", liked ? "var(--green)" : "none");
  path.setAttribute("stroke", liked ? "var(--green)" : "currentColor");
  likeBtn.classList.toggle("active", !!liked);
}

/* ---------------- PLAYBACK ---------------- */
function loadAndPlayById(id) {
  const index = songs.findIndex(s => s.id === id);
  if (index === -1) return;
  loadAndPlay(index);
}

function loadAndPlay(index) {
  if (index < 0 || index >= songs.length) return;
  currentIndex = index;
  const song = songs[index];

  audio.src = song.src;
  npCover.src = song.cover;
  npTitle.textContent = song.title;
  npArtist.textContent = song.artist;

  audio.play()
    .then(() => { isPlaying = true; updatePlayIcon(); })
    .catch(() => {
      npTitle.textContent = `${song.title} (couldn't play file)`;
      isPlaying = false;
      updatePlayIcon();
    });

  renderTable(searchInput.value, activePlaylistId);
  updateNowPlayingLikeState();
}

function togglePlay() {
  if (currentIndex === -1) { loadAndPlay(0); return; }
  if (isPlaying) {
    audio.pause();
    isPlaying = false;
  } else {
    audio.play();
    isPlaying = true;
  }
  updatePlayIcon();
}

function updatePlayIcon() {
  playIcon.innerHTML = isPlaying
    ? '<path fill="currentColor" d="M6 5h4v14H6zm8 0h4v14h-4z"/>'
    : '<path fill="currentColor" d="M8 5v14l11-7z"/>';
}

function playNext() {
  const list = currentSongList();
  if (list.length === 0) return;
  const currentListIndex = list.findIndex(s => s.id === currentSongId());
  let nextListIndex;
  if (isShuffled) {
    nextListIndex = Math.floor(Math.random() * list.length);
  } else {
    nextListIndex = (currentListIndex + 1) % list.length;
  }
  loadAndPlayById(list[nextListIndex].id);
}

function playPrev() {
  const list = currentSongList();
  if (list.length === 0) return;
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  const currentListIndex = list.findIndex(s => s.id === currentSongId());
  const prevListIndex = (currentListIndex - 1 + list.length) % list.length;
  loadAndPlayById(list[prevListIndex].id);
}

/* ---------------- PLAYER EVENTS ---------------- */
playBtn.addEventListener("click", togglePlay);
nextBtn.addEventListener("click", playNext);
prevBtn.addEventListener("click", playPrev);

shuffleBtn.addEventListener("click", () => {
  isShuffled = !isShuffled;
  shuffleBtn.classList.toggle("active", isShuffled);
});

repeatBtn.addEventListener("click", () => {
  isRepeating = !isRepeating;
  repeatBtn.classList.toggle("active", isRepeating);
});

audio.addEventListener("timeupdate", () => {
  if (!audio.duration) return;
  seekBar.value = (audio.currentTime / audio.duration) * 100;
  currentTimeEl.textContent = formatTime(audio.currentTime);
});

audio.addEventListener("loadedmetadata", () => {
  durationTimeEl.textContent = formatTime(audio.duration);
});

audio.addEventListener("ended", () => {
  if (isRepeating) {
    audio.currentTime = 0;
    audio.play();
  } else {
    playNext();
  }
});

seekBar.addEventListener("input", () => {
  if (!audio.duration) return;
  audio.currentTime = (seekBar.value / 100) * audio.duration;
});

volumeBar.addEventListener("input", () => {
  audio.volume = volumeBar.value / 100;
});
audio.volume = volumeBar.value / 100;

searchInput.addEventListener("input", () => {
  renderTable(searchInput.value, activePlaylistId);
});

/* Home / Search sidebar links */
navItems.forEach(item => {
  item.addEventListener("click", (e) => {
    e.preventDefault();
    navItems.forEach(n => n.classList.remove("active"));
    item.classList.add("active");

    if (item.dataset.view === "search") {
      searchInput.focus();
    } else {
      mainEl.scrollTo({ top: 0, behavior: "smooth" });
      searchInput.value = "";
      renderTable("", null);
      renderPlaylists();
    }
  });
});

/* Like button on the now-playing bar */
likeBtn.addEventListener("click", () => {
  const id = currentSongId();
  if (id) toggleLike(id);
});

/* Back / forward arrows — scroll the main pane */
backBtn.addEventListener("click", () => mainEl.scrollBy({ top: -400, behavior: "smooth" }));
forwardBtn.addEventListener("click", () => mainEl.scrollBy({ top: 400, behavior: "smooth" }));

/* ---------------- CREATE PLAYLIST ---------------- */
newPlaylistBtn.addEventListener("click", async () => {
  const name = prompt("Playlist name");
  if (!name || !name.trim()) return;
  await apiPost("/playlists", { name: name.trim() });
  await loadAll();
});

/* ---------------- UPLOAD SONG ---------------- */
uploadToggleBtn.addEventListener("click", () => {
  uploadForm.classList.toggle("hidden");
  uploadStatus.textContent = "";
  uploadStatus.className = "upload-status";
});
uploadCancelBtn.addEventListener("click", () => {
  uploadForm.classList.add("hidden");
  uploadForm.reset();
  uploadStatus.textContent = "";
  uploadStatus.className = "upload-status";
});

uploadForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = uploadForm.querySelector(".upload-submit-btn");
  submitBtn.disabled = true;
  uploadStatus.textContent = "Uploading…";
  uploadStatus.className = "upload-status";

  const formData = new FormData();
  formData.append("title", document.getElementById("upload-title").value);
  formData.append("artist", document.getElementById("upload-artist").value);
  formData.append("album", document.getElementById("upload-album").value);
  const audioFile = document.getElementById("upload-audio").files[0];
  const coverFile = document.getElementById("upload-cover").files[0];
  if (audioFile) formData.append("audio", audioFile);
  if (coverFile) formData.append("cover", coverFile);

  try {
    const res = await fetch(`${API}/songs`, { method: "POST", body: formData });
    if (!res.ok) throw new Error((await res.json()).error || "Upload failed");
    uploadStatus.textContent = "Song added!";
    uploadStatus.className = "upload-status success";
    uploadForm.reset();
    await loadAll();
    setTimeout(() => uploadForm.classList.add("hidden"), 800);
  } catch (err) {
    uploadStatus.textContent = err.message;
    uploadStatus.className = "upload-status error";
  } finally {
    submitBtn.disabled = false;
  }
});

/* ---------------- GREETING ---------------- */
function setGreeting() {
  const hour = new Date().getHours();
  const greeting = document.getElementById("greeting");
  if (hour < 12) greeting.textContent = "Good morning";
  else if (hour < 18) greeting.textContent = "Good afternoon";
  else greeting.textContent = "Good evening";
}

/* ---------------- INIT ---------------- */
setGreeting();
loadAll();
