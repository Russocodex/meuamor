/* =========================================================
   player.js
   Player global com playlist + persistência no localStorage
   - Play/Pause, Próxima/Anterior, Volume
   - Drawer de playlist
   - Estado continua entre páginas (música, tempo, volume)
   ========================================================= */

(() => {
  const PLAYLIST_KEY = "love_site_playlist_v1";
  const STATE_KEY    = "love_site_player_state_v1";

  const DEFAULT_STATE = {
    currentIndex: 0,
    volume: 0.7,
    isPlaying: false,
    currentTime: 0
  };

  // ---------- Helpers ----------
  function clamp(n, min, max){ return Math.max(min, Math.min(max, n)); }

  function safeJSONParse(raw, fallback){
    try { return JSON.parse(raw); } catch { return fallback; }
  }

  function getPlaylist(){
    const list = safeJSONParse(localStorage.getItem(PLAYLIST_KEY) || "[]", []);
    return Array.isArray(list) ? list : [];
  }

  function setPlaylist(list){
    localStorage.setItem(PLAYLIST_KEY, JSON.stringify(list));
  }

  function getState(){
    const st = safeJSONParse(localStorage.getItem(STATE_KEY) || "null", null);
    return st ? { ...DEFAULT_STATE, ...st } : { ...DEFAULT_STATE };
  }

  function setState(partial){
    const prev = getState();
    const next = { ...prev, ...partial };
    localStorage.setItem(STATE_KEY, JSON.stringify(next));
    return next;
  }

  function formatNowPlaying(track){
    if (!track) return "—";
    const t = track.title || "Sem título";
    const a = track.artist ? ` — ${track.artist}` : "";
    return t + a;
  }

  // ---------- DOM refs (se existir na página) ----------
  function qs(id){ return document.getElementById(id); }

  function getUI(){
    return {
      audio: qs("audio"),
      nowPlaying: qs("nowPlaying"),

      prevBtn: qs("prevTrack"),
      toggleBtn: qs("toggleTrack"),
      nextBtn: qs("nextTrack"),
      volume: qs("volume"),
      drawerBtn: qs("drawerBtn"),

      // botões extras da Home (se existirem)
      openPlaylist: qs("openPlaylist"),
      playPauseBtn: qs("playPauseBtn"),
      addMusicBtn: qs("addMusicBtn"),
    };
  }

  // ---------- Drawer ----------
  function ensureDrawer(){
    let drawer = document.getElementById("playlist-drawer");
    if (drawer) return drawer;

    drawer = document.createElement("div");
    drawer.id = "playlist-drawer";
    drawer.setAttribute("aria-hidden", "true");
    drawer.innerHTML = `
      <div id="playlist-panel">
        <div class="panel-head">
          <div class="panel-title">
            <b>🎶 Nossa Playlist</b>
            <small id="playlist-sub">—</small>
          </div>
          <div style="display:flex; gap:10px; align-items:center;">
            <button class="btn sm ghost" type="button" id="playlist-add" data-editor-only>+ Adicionar</button>
            <button class="btn sm" type="button" id="playlist-close">Fechar ✕</button>
          </div>
        </div>
        <div class="panel-body">
          <div class="list" id="playlist-rows"></div>
        </div>
      </div>
    `;
    document.body.appendChild(drawer);

    // Fechar clicando fora
    drawer.addEventListener("click", (e) => {
      if (e.target === drawer) closeDrawer();
    });

    // Botão fechar
    drawer.querySelector("#playlist-close").addEventListener("click", closeDrawer);

    return drawer;
  }

  function openDrawer(){
    const drawer = ensureDrawer();
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    renderDrawer();
  }

  function closeDrawer(){
    const drawer = document.getElementById("playlist-drawer");
    if (!drawer) return;
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
  }

  function renderDrawer(){
    const drawer = ensureDrawer();
    const rows = drawer.querySelector("#playlist-rows");
    const sub  = drawer.querySelector("#playlist-sub");

    const playlist = getPlaylist();
    const state = getState();
    sub.textContent = playlist.length ? `${playlist.length} músicas` : "Nenhuma música cadastrada";

    if (!playlist.length){
      rows.innerHTML = `
        <div class="item">
          <div class="title" style="margin:0;">Playlist vazia</div>
          <p class="p mt8">Você pode adicionar músicas (mp3) em <b>/assets/music</b> e cadastrar pelo botão “Adicionar”.</p>
          <p class="help mt12">Dica: como as páginas estão em <b>/pages</b>, o caminho típico é: <b>../assets/music/NOME.mp3</b></p>
        </div>
      `;
      return;
    }

    rows.innerHTML = playlist.map((t, i) => {
      const isPlaying = i === state.currentIndex;
      const title = escapeHtml(t.title || `Música ${i+1}`);
      const artist = escapeHtml(t.artist || "Nossa trilha 💞");
      return `
        <div class="track-row ${isPlaying ? "is-playing" : ""}">
          <div class="left">
            <b>${title}</b>
            <small>${artist}</small>
          </div>
          <div class="right">
            <button class="btn sm" type="button" data-play="${i}">▶️</button>
            <button class="btn sm danger" type="button" data-del="${i}" data-editor-only>🗑</button>
          </div>
        </div>
      `;
    }).join("");

    // Play
    rows.querySelectorAll("[data-play]").forEach(btn => {
      btn.addEventListener("click", () => {
        const i = Number(btn.getAttribute("data-play"));
        playIndex(i, true);
      });
    });

    // Delete (só editor)
    rows.querySelectorAll("[data-del]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (!window.Auth || !Auth.isEditor || !Auth.isEditor()) return;
        const i = Number(btn.getAttribute("data-del"));
        const pl = getPlaylist();
        pl.splice(i, 1);
        setPlaylist(pl);

        // Ajusta índice
        const st = getState();
        const nextIndex = clamp(st.currentIndex, 0, Math.max(0, pl.length - 1));
        setState({ currentIndex: nextIndex });

        renderDrawer();
        syncUI();
      });
    });

    // Atualiza visibilidade editor-only (auth.js cuida no DOMContentLoaded,
    // mas como o drawer é criado depois, precisamos aplicar também)
    if (window.Auth && typeof Auth.isEditor === "function") {
      drawer.querySelectorAll("[data-editor-only]").forEach(el => {
        el.classList.toggle("hidden", !Auth.isEditor());
      });
    }
  }

  function escapeHtml(str){
    return String(str)
      .replaceAll("&","&amp;")
      .replaceAll("<","&lt;")
      .replaceAll(">","&gt;")
      .replaceAll('"',"&quot;")
      .replaceAll("'","&#039;");
  }

  // ---------- Player core ----------
  function getTrack(i){
    const pl = getPlaylist();
    if (!pl.length) return null;
    const idx = clamp(i, 0, pl.length - 1);
    return pl[idx] || null;
  }

  function loadTrack(index, keepTime=false){
    const ui = getUI();
    if (!ui.audio) return;

    const pl = getPlaylist();
    if (!pl.length) {
      ui.audio.removeAttribute("src");
      ui.audio.load();
      setState({ currentIndex: 0, currentTime: 0, isPlaying: false });
      syncUI();
      return;
    }

    const idx = clamp(index, 0, pl.length - 1);
    const track = pl[idx];

    // URL precisa funcionar dentro de /pages:
    // ex: ../assets/music/minha_musica.mp3
    ui.audio.src = track.url;
    ui.audio.load();

    const st = getState();
    setState({ currentIndex: idx, currentTime: keepTime ? st.currentTime : 0 });

    // tenta restaurar tempo
    ui.audio.addEventListener("loadedmetadata", () => {
      const s = getState();
      if (keepTime && Number.isFinite(s.currentTime) && s.currentTime > 0 && s.currentTime < ui.audio.duration) {
        ui.audio.currentTime = s.currentTime;
      }
    }, { once: true });

    syncUI();
  }

  async function playIndex(index, userGesture=false){
    const ui = getUI();
    if (!ui.audio) return;

    loadTrack(index, false);
    setState({ isPlaying: true });

    // tentar tocar (autoplay pode falhar sem gesto do usuário)
    try {
      await ui.audio.play();
    } catch (e) {
      // se falhar, marcamos como pausado (a não ser que seja gesto do usuário)
      if (!userGesture) setState({ isPlaying: false });
    }
    syncUI();
    renderDrawer(); // atualiza highlight
  }

  async function toggle(userGesture=false){
    const ui = getUI();
    if (!ui.audio) return;

    const st = getState();
    const pl = getPlaylist();

    if (!pl.length) return;

    // se não tem src ainda, carrega a atual
    if (!ui.audio.src) loadTrack(st.currentIndex, true);

    if (ui.audio.paused) {
      setState({ isPlaying: true });
      try {
        await ui.audio.play();
      } catch (e) {
        if (!userGesture) setState({ isPlaying: false });
      }
    } else {
      ui.audio.pause();
      setState({ isPlaying: false });
    }
    syncUI();
    renderDrawer();
  }

  function next(userGesture=false){
    const pl = getPlaylist();
    if (!pl.length) return;
    const st = getState();
    const nextIndex = (st.currentIndex + 1) % pl.length;
    playIndex(nextIndex, userGesture);
  }

  function prev(userGesture=false){
    const pl = getPlaylist();
    if (!pl.length) return;
    const st = getState();
    const prevIndex = (st.currentIndex - 1 + pl.length) % pl.length;
    playIndex(prevIndex, userGesture);
  }

  function syncUI(){
    const ui = getUI();
    if (!ui.audio) return;

    const st = getState();
    const track = getTrack(st.currentIndex);

    // volume
    ui.audio.volume = clamp(Number(st.volume ?? 0.7), 0, 1);
    if (ui.volume) ui.volume.value = String(ui.audio.volume);

    // now playing
    if (ui.nowPlaying) ui.nowPlaying.textContent = formatNowPlaying(track);

    // play/pause icon
    const playing = !ui.audio.paused;
    if (ui.toggleBtn) ui.toggleBtn.textContent = playing ? "⏸" : "▶️";
  }

  function saveProgress(){
    const ui = getUI();
    if (!ui.audio) return;
    const st = getState();
    setState({
      currentTime: ui.audio.currentTime || st.currentTime || 0,
      isPlaying: !ui.audio.paused
    });
  }

  // ---------- Editor: adicionar música ----------
  function addTrackFlow(){
    if (!window.Auth || !Auth.isEditor || !Auth.isEditor()) return;

    const title = (prompt("Nome da música (ex: 'Perfect')") || "").trim();
    if (!title) return;

    const artist = (prompt("Artista (opcional)") || "").trim();

    const mode = (prompt(
      "Como você quer adicionar?\n" +
      "1 = arquivo local em /assets/music\n" +
      "2 = URL (link direto .mp3)\n\n" +
      "Digite 1 ou 2:"
    ) || "").trim();

    let url = "";

    if (mode === "2") {
      url = (prompt("Cole a URL direta da música (.mp3):") || "").trim();
      if (!url) return;
    } else {
      const file = (prompt("Nome do arquivo dentro de /assets/music (ex: minha_musica.mp3):") || "").trim();
      if (!file) return;
      url = `../assets/music/${file}`;
    }

    const pl = getPlaylist();
    pl.push({
      title,
      artist: artist || "",
      url
    });
    setPlaylist(pl);

    // se era a primeira música, carrega
    const st = getState();
    if (!pl.length) return;
    if (!getUI().audio?.src) loadTrack(st.currentIndex, true);

    renderDrawer();
    syncUI();
  }

  // ---------- Init ----------
  function bindUI(){
    const ui = getUI();
    if (!ui.audio) return; // sem player nessa página

    // Estado inicial
    const st = getState();
    ui.audio.volume = clamp(Number(st.volume), 0, 1);
    if (ui.volume) ui.volume.value = String(ui.audio.volume);

    // Carrega a track atual (sem tocar)
    loadTrack(st.currentIndex, true);

    // Controles
    ui.prevBtn?.addEventListener("click", () => prev(true));
    ui.nextBtn?.addEventListener("click", () => next(true));
    ui.toggleBtn?.addEventListener("click", () => toggle(true));
    ui.drawerBtn?.addEventListener("click", openDrawer);

    // Home extra
    ui.openPlaylist?.addEventListener("click", openDrawer);
    ui.playPauseBtn?.addEventListener("click", () => toggle(true));
    ui.addMusicBtn?.addEventListener("click", () => {
      openDrawer();
      addTrackFlow();
    });

    // Drawer add button
    const drawer = ensureDrawer();
    drawer.querySelector("#playlist-add").addEventListener("click", addTrackFlow);

    // Volume
    ui.volume?.addEventListener("input", () => {
      const v = clamp(Number(ui.volume.value), 0, 1);
      ui.audio.volume = v;
      setState({ volume: v });
    });

    // Auto next ao terminar
    ui.audio.addEventListener("ended", () => next(false));

    // Salva progresso
    ui.audio.addEventListener("timeupdate", () => {
      // salva a cada ~2s (leve)
      const t = ui.audio.currentTime || 0;
      if (Math.floor(t) % 2 === 0) saveProgress();
    });

    window.addEventListener("beforeunload", saveProgress);

    // Se estava tocando, tenta retomar (pode ser bloqueado pelo browser)
    if (st.isPlaying) {
      toggle(false);
    }

    // Fecha drawer com ESC
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDrawer();
    });

    // se auth já carregou, aplica editor-only no drawer
    if (window.Auth && typeof Auth.isEditor === "function") {
      drawer.querySelectorAll("[data-editor-only]").forEach(el => {
        el.classList.toggle("hidden", !Auth.isEditor());
      });
    }

    syncUI();
    renderDrawer();
  }

  // Expor API pro restante do site (home highlights/playlist)
  window.Player = {
    getPlaylist,
    setPlaylist,
    playIndex,
    toggle,
    next,
    prev,
    openDrawer,
    closeDrawer
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindUI);
  } else {
    bindUI();
  }
})();
