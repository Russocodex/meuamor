/* ===========================
   js/momentos.js
   - Momentos + Reação em botão (dropdown)
   - 1 reação por pessoa (editor/reader)
   - Mostra no momento a reação da pessoa logada
   =========================== */
(() => {
  const KEY = "love_site_moments_v1";
  const REFRESH_MS = 2500;

  // Reações disponíveis
  const REACTIONS = ["💖","✨","🥰","😂","😢","🔥"];

  // --------- Utils ----------
  function safeParse(raw, fallback){
    try { return JSON.parse(raw); } catch { return fallback; }
  }
  function loadAll(){
    const list = safeParse(localStorage.getItem(KEY) || "[]", []);
    return Array.isArray(list) ? list : [];
  }
  function saveAll(list){
    localStorage.setItem(KEY, JSON.stringify(list));
  }
  function uid(){
    return "M_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }
  function escapeHtml(str){
    return String(str ?? "")
      .replaceAll("&","&amp;")
      .replaceAll("<","&lt;")
      .replaceAll(">","&gt;")
      .replaceAll('"',"&quot;")
      .replaceAll("'","&#039;");
  }
  function formatDateTime(ts){
    if (!ts) return "—";
    return new Date(ts).toLocaleString("pt-BR");
  }

  function getSession(){
    return window.Auth && typeof Auth.getSession === "function" ? Auth.getSession() : null;
  }
  function isEditor(){
    return window.Auth && typeof Auth.isEditor === "function" && Auth.isEditor();
  }
  function getUserKey(){
    // Como são só vocês 2, usamos role (editor/reader)
    const s = getSession();
    return s?.role || "guest";
  }

  // --------- Normalize ----------
  function normalizeMoment(m){
    const out = { ...m };

    // reactedBy: { reader: "💖", editor: "✨" }
    if (!out.reactedBy || typeof out.reactedBy !== "object"){
      out.reactedBy = {};
    }
    return out;
  }

  function normalizeAll(list){
    let changed = false;
    const out = list.map(m => {
      const nm = normalizeMoment(m);
      if (JSON.stringify(nm) !== JSON.stringify(m)) changed = true;
      return nm;
    });
    if (changed) saveAll(out);
    return out;
  }

  // --------- DOM ----------
  const els = {
    feed: document.getElementById("feed"),
    search: document.getElementById("searchInput"),
    refresh: document.getElementById("refreshBtn"),
    countBadge: document.getElementById("momentsCountBadge"),
    readerNote: document.getElementById("readerNote"),

    modal: document.getElementById("momentModal"),
    openModalBtn: document.getElementById("newMomentBtn"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    text: document.getElementById("momentText"),
    saveBtn: document.getElementById("saveBtn"),
  };

  let lastSnapshot = "";
  let editingId = null;

  // --------- Filter ----------
  function getVisible(list){
    const q = (els.search?.value || "").trim().toLowerCase();
    let out = list.slice().sort((a,b)=> (b.createdAt||0)-(a.createdAt||0));
    if (q) out = out.filter(x => (x.message || "").toLowerCase().includes(q));
    return out;
  }

  // --------- Render ----------
  function render(){
    let all = loadAll();
    all = normalizeAll(all);

    const visible = getVisible(all);
    if (els.countBadge) els.countBadge.textContent = String(all.length);

    if (!visible.length){
      els.feed.innerHTML = `
        <div class="empty">
          <b>Nenhum momento ainda…</b>
          <div class="p mt8">Quando o João postar, vai aparecer automaticamente 💞</div>
        </div>
      `;
      return;
    }

    const userKey = getUserKey();

    els.feed.innerHTML = visible.map(m => {
      const myReaction = m.reactedBy?.[userKey] || "";

// 🔥 Editor vê a reação da leitora
let otherReaction = "";
if (isEditor()) {
  otherReaction = m.reactedBy?.["reader"] || "";
}


      const emojisHTML = REACTIONS.map(e => `
        <div class="react-emoji ${myReaction === e ? "selected" : ""}"
             data-pick="${escapeHtml(m.id)}"
             data-emoji="${escapeHtml(e)}"
             title="Reagir com ${escapeHtml(e)}">${e}</div>
      `).join("");

      return `
        <div class="moment">
          <div class="text">${escapeHtml(m.message || "")}</div>

          <div class="react-row">
            <div class="react-btn">
              <button class="react-open ${myReaction ? "active" : ""}" type="button"
                      data-open="${escapeHtml(m.id)}">
                ${myReaction && userKey === "reader" ? `
  <span class="react-pill">
    <span>Sua reação:</span> 
    <b class="react-value">${escapeHtml(myReaction)}</b>
  </span>
` : ""}

${isEditor() && otherReaction ? `
  <span class="react-pill">
    <span>Reação dela:</span> 
    <b class="react-value">${escapeHtml(otherReaction)}</b>
  </span>
` : ""}


              <div class="react-menu" id="menu_${escapeHtml(m.id)}" aria-hidden="true">
                ${emojisHTML}
              </div>
            </div>

            ${myReaction ? `
              <span class="react-pill">
                <span>Sua reação:</span> <b class="react-value">${escapeHtml(myReaction)}</b>
              </span>
            ` : ""}
          </div>

          <div class="meta">
            <span>🕒 ${escapeHtml(formatDateTime(m.createdAt))}</span>
            ${isEditor() ? `<span style="opacity:.85">ID: ${escapeHtml(m.id)}</span>` : ""}
          </div>

          ${isEditor() ? `
            <div class="mt12" style="display:flex; gap:10px; flex-wrap:wrap;">
              <button class="btn sm" type="button" data-edit="${escapeHtml(m.id)}">Editar ✍️</button>
              <button class="btn sm danger" type="button" data-del="${escapeHtml(m.id)}">Deletar 🗑</button>
            </div>
          ` : ""}
        </div>
      `;
    }).join("");

    bindReactions();
    bindEditorActions();
  }

  // --------- Bind reactions (open/close/pick) ----------
  function bindReactions(){
    // abrir/fechar menu
    els.feed.querySelectorAll("[data-open]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-open");
        toggleMenu(id);
      });
    });

    // escolher emoji
    els.feed.querySelectorAll("[data-pick]").forEach(el => {
      el.addEventListener("click", () => {
        const id = el.getAttribute("data-pick");
        const emoji = el.getAttribute("data-emoji");
        pickReaction(id, emoji);
        closeMenu(id);
      });
    });

    // fechar ao clicar fora
    document.addEventListener("click", onDocClickOnce, { capture: true });
  }

  let docListenerAdded = false;
  function onDocClickOnce(e){
    if (docListenerAdded) return;
    docListenerAdded = true;

    // this function is installed with capture true repeatedly if we re-render,
    // so we guard with docListenerAdded and keep it lightweight.
    setTimeout(() => { docListenerAdded = false; }, 0);

    // Se clicou fora de qualquer react-btn, fecha todos
    const clickedInside = e.target.closest && e.target.closest(".react-btn");
    if (!clickedInside) closeAllMenus();
  }

  function toggleMenu(id){
    closeAllMenus(id);
    const menu = document.getElementById(`menu_${id}`);
    if (!menu) return;

    const isOpen = menu.classList.contains("open");
    if (isOpen){
      menu.classList.remove("open");
      menu.setAttribute("aria-hidden", "true");
    } else {
      menu.classList.add("open");
      menu.setAttribute("aria-hidden", "false");
    }
  }

  function closeMenu(id){
    const menu = document.getElementById(`menu_${id}`);
    if (!menu) return;
    menu.classList.remove("open");
    menu.setAttribute("aria-hidden", "true");
  }

  function closeAllMenus(exceptId=null){
    document.querySelectorAll(".react-menu.open").forEach(menu => {
      if (exceptId && menu.id === `menu_${exceptId}`) return;
      menu.classList.remove("open");
      menu.setAttribute("aria-hidden", "true");
    });
  }

  // --------- Reaction logic ----------
  function pickReaction(id, emoji){
    const userKey = getUserKey();
    if (userKey === "guest") return;

    let all = loadAll();
    all = normalizeAll(all);

    const idx = all.findIndex(x => x.id === id);
    if (idx === -1) return;

    const m = normalizeMoment(all[idx]);
    const prev = m.reactedBy[userKey] || "";

    // Se clicar na mesma reação, remove
    if (prev === emoji){
      m.reactedBy[userKey] = "";
    } else {
      m.reactedBy[userKey] = emoji;
    }

    m.updatedAt = Date.now();
    all[idx] = m;
    saveAll(all);

    render(); // re-render pra atualizar o texto do botão
  }

  // --------- Editor actions ----------
  function bindEditorActions(){
    if (!isEditor()) return;

    els.feed.querySelectorAll("[data-del]").forEach(btn => {
      btn.addEventListener("click", () => removeMoment(btn.getAttribute("data-del")));
    });

    els.feed.querySelectorAll("[data-edit]").forEach(btn => {
      btn.addEventListener("click", () => openEdit(btn.getAttribute("data-edit")));
    });
  }

  // --------- CRUD (Editor) ----------
  function openModal(){
    if (!isEditor()) return;
    editingId = null;
    els.text.value = "";
    els.modal.classList.add("open");
    els.modal.setAttribute("aria-hidden", "false");
    els.text.focus();
  }

  function closeModal(){
    els.modal.classList.remove("open");
    els.modal.setAttribute("aria-hidden", "true");
  }

  function openEdit(id){
    if (!isEditor()) return;
    const all = loadAll();
    const found = all.find(x => x.id === id);
    if (!found) return;
    editingId = id;
    els.text.value = found.message || "";
    els.modal.classList.add("open");
    els.modal.setAttribute("aria-hidden", "false");
    els.text.focus();
  }

  function saveMoment(){
    if (!isEditor()) return;

    const msg = (els.text.value || "").trim();
    if (!msg){
      alert("Escreva uma mensagem 💖");
      return;
    }

    let all = loadAll();
    all = normalizeAll(all);

    const now = Date.now();

    if (!editingId){
      all.push(normalizeMoment({
        id: uid(),
        message: msg,
        createdAt: now,
        updatedAt: now,
        reactedBy: {}
      }));
    } else {
      const idx = all.findIndex(x => x.id === editingId);
      if (idx !== -1){
        all[idx] = normalizeMoment({ ...all[idx], message: msg, updatedAt: now });
      }
    }

    saveAll(all);
    closeModal();
    render();
  }

  function removeMoment(id){
    if (!isEditor()) return;
    const all = loadAll();
    const found = all.find(x => x.id === id);
    if (!found) return;

    const ok = confirm("Deletar esse momento?");
    if (!ok) return;

    const next = all.filter(x => x.id !== id);
    saveAll(next);
    render();
  }

  // --------- Auto refresh ----------
  function snapshot(list){
    // updatedAt muda quando reage -> atualiza automático
    return list
      .slice()
      .sort((a,b)=> (b.createdAt||0)-(a.createdAt||0))
      .map(x => [x.id, x.updatedAt].join("|"))
      .join(";");
  }

  function autoRefresh(){
    let all = loadAll();
    all = normalizeAll(all);
    const snap = snapshot(all);
    if (snap !== lastSnapshot){
      lastSnapshot = snap;
      render();
    }
  }

  // --------- Init ----------
  function bind(){
    if (els.readerNote) els.readerNote.style.display = isEditor() ? "none" : "block";

    els.search?.addEventListener("input", render);
    els.refresh?.addEventListener("click", autoRefresh);

    els.openModalBtn?.addEventListener("click", openModal);
    els.closeModalBtn?.addEventListener("click", closeModal);

    // fechar modal clicando fora
    els.modal?.addEventListener("click", (e) => {
      if (e.target === els.modal) closeModal();
    });

    els.saveBtn?.addEventListener("click", saveMoment);

    // Atalho: #new abre modal
    if (location.hash === "#new" && isEditor()){
      setTimeout(openModal, 150);
    }

    let all = loadAll();
    all = normalizeAll(all);
    lastSnapshot = snapshot(all);

    render();
    setInterval(autoRefresh, REFRESH_MS);
  }

  document.addEventListener("DOMContentLoaded", bind);
})();
