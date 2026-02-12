/* =========================================================
   cartas.js
   - CRUD de cartas (Editor)
   - Leitora vê só publicadas
   - Auto atualização (para aparecer carta nova sozinha)
   - Storage: localStorage "love_site_letters_v1"
   ========================================================= */

(() => {
  const KEY = "love_site_letters_v1";
  const REFRESH_MS = 3000;

  // --------- Utils ----------
  function safeParse(raw, fallback) {
    try { return JSON.parse(raw); } catch { return fallback; }
  }

  function loadAll() {
    const list = safeParse(localStorage.getItem(KEY) || "[]", []);
    return Array.isArray(list) ? list : [];
  }

  function saveAll(list) {
    localStorage.setItem(KEY, JSON.stringify(list));
  }

  function uid() {
    return "L_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function formatDate(ts) {
    if (!ts) return "—";
    const d = new Date(ts);
    return d.toLocaleDateString("pt-BR");
  }

  function formatDateTime(ts) {
    if (!ts) return "—";
    const d = new Date(ts);
    return d.toLocaleString("pt-BR");
  }

  // --------- State ----------
  let selectedId = null;
  let lastSnapshot = ""; // pra auto-refresh sem piscar

  // --------- DOM ----------
  const els = {
    list: document.getElementById("lettersList"),
    search: document.getElementById("searchInput"),
    refresh: document.getElementById("refreshBtn"),
    newBtn: document.getElementById("newLetterBtn"),

    viewerEmpty: document.getElementById("viewerEmpty"),
    viewer: document.getElementById("viewer"),
    pubBadge: document.getElementById("pubBadge"),
    viewTitle: document.getElementById("viewTitle"),
    viewDate: document.getElementById("viewDate"),
    viewUpdated: document.getElementById("viewUpdated"),
    viewContent: document.getElementById("viewContent"),

    editBtn: document.getElementById("editBtn"),
    togglePublishBtn: document.getElementById("togglePublishBtn"),
    deleteBtn: document.getElementById("deleteBtn"),

    modal: document.getElementById("letterModal"),
    closeModal: document.getElementById("closeModalBtn"),
    modalHint: document.getElementById("modalHint"),
    inputTitle: document.getElementById("letterTitle"),
    inputContent: document.getElementById("letterContent"),
    saveDraft: document.getElementById("saveDraftBtn"),
    savePublish: document.getElementById("savePublishBtn"),

    readerNote: document.getElementById("readerNote"),
  };

  function isEditor() {
    return window.Auth && typeof Auth.isEditor === "function" && Auth.isEditor();
  }

  // --------- Filtered view ----------
  function getVisibleLetters(all) {
    const q = (els.search?.value || "").trim().toLowerCase();
    const editor = isEditor();

    let list = all.slice();

    // leitora vê só publicadas
    if (!editor) list = list.filter(x => x && x.published === true);

    // busca
    if (q) list = list.filter(x => (x.title || "").toLowerCase().includes(q));

    // ordem: mais novas primeiro
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return list;
  }

  // --------- Render list ----------
  function renderList() {
    const all = loadAll();
    const visible = getVisibleLetters(all);

    if (!visible.length) {
      els.list.innerHTML = `
        <div class="empty">
          <b>Nenhuma carta por aqui ainda…</b>
          <div class="p mt8">Quando o João publicar, vai aparecer automaticamente 💖</div>
        </div>
      `;
      // limpa viewer se não houver nada
      if (!isEditor()) select(null);
      return;
    }

    els.list.innerHTML = visible.map(l => {
      const active = l.id === selectedId ? "active" : "";
      const preview = (l.content || "").trim().slice(0, 120);
      return `
        <div class="letter-item ${active}" data-id="${escapeHtml(l.id)}">
          <div class="meta">
            <span class="badge">${l.published ? "💖 Publicada" : "📝 Rascunho"}</span>
            <span>${formatDate(l.createdAt)}</span>
          </div>
          <div class="letter-title">${escapeHtml(l.title || "Sem título")}</div>
          <div class="letter-preview">${escapeHtml(preview || "—")}${(l.content || "").length > 120 ? "…" : ""}</div>
        </div>
      `;
    }).join("");

    els.list.querySelectorAll("[data-id]").forEach(item => {
      item.addEventListener("click", () => {
        select(item.getAttribute("data-id"));
      });
    });

    // se nada selecionado, seleciona a primeira
    if (!selectedId) {
      select(visible[0].id);
    } else {
      // se selecionado não está mais visível, seleciona primeira
      const stillVisible = visible.some(x => x.id === selectedId);
      if (!stillVisible) select(visible[0].id);
    }
  }

  // --------- Render viewer ----------
  function select(id) {
    selectedId = id;

    const all = loadAll();
    const letter = all.find(x => x.id === selectedId);

    // Atualiza "active" na lista
    document.querySelectorAll(".letter-item").forEach(el => {
      el.classList.toggle("active", el.getAttribute("data-id") === selectedId);
    });

    if (!letter) {
      els.viewerEmpty.classList.remove("hidden");
      els.viewer.classList.add("hidden");
      els.pubBadge.textContent = "—";
      return;
    }

    // Leitora não deve ver rascunho mesmo se tiver ID antigo
    if (!isEditor() && letter.published !== true) {
      els.viewerEmpty.classList.remove("hidden");
      els.viewer.classList.add("hidden");
      els.pubBadge.textContent = "—";
      return;
    }

    els.viewerEmpty.classList.add("hidden");
    els.viewer.classList.remove("hidden");

    els.viewTitle.textContent = letter.title || "Sem título";
    els.viewDate.textContent = `Criada: ${formatDateTime(letter.createdAt)}`;
    els.viewUpdated.textContent = `Atualizada: ${formatDateTime(letter.updatedAt || letter.createdAt)}`;

    els.pubBadge.textContent = letter.published ? "💖 Publicada" : "📝 Rascunho";

    // conteúdo como texto (seguro)
    els.viewContent.textContent = letter.content || "";
  }

  // --------- Modal ----------
  let editingId = null;

  function openModal(mode) {
    if (!isEditor()) return;

    els.modal.classList.add("open");
    els.modal.setAttribute("aria-hidden", "false");

    if (mode === "new") {
      editingId = null;
      els.modalHint.textContent = "Nova carta ✨";
      els.inputTitle.value = "";
      els.inputContent.value = "";
      els.inputTitle.focus();
      return;
    }

    // edit
    const all = loadAll();
    const letter = all.find(x => x.id === selectedId);
    if (!letter) return;

    editingId = letter.id;
    els.modalHint.textContent = "Editando carta ✍️";
    els.inputTitle.value = letter.title || "";
    els.inputContent.value = letter.content || "";
    els.inputTitle.focus();
  }

  function closeModal() {
    els.modal.classList.remove("open");
    els.modal.setAttribute("aria-hidden", "true");
  }

  function upsertLetter({ publish }) {
    if (!isEditor()) return;

    const title = (els.inputTitle.value || "").trim();
    const content = (els.inputContent.value || "").trim();

    if (!title && !content) {
      alert("Escreva pelo menos um título ou um conteúdo 💖");
      return;
    }

    const all = loadAll();
    const now = Date.now();

    if (!editingId) {
      const letter = {
        id: uid(),
        title: title || "Sem título",
        content,
        createdAt: now,
        updatedAt: now,
        published: !!publish
      };
      all.push(letter);
      saveAll(all);
      selectedId = letter.id;
    } else {
      const idx = all.findIndex(x => x.id === editingId);
      if (idx === -1) return;

      all[idx] = {
        ...all[idx],
        title: title || "Sem título",
        content,
        updatedAt: now,
        // se clicou salvar e publicar, publica. Se não, mantém estado atual.
        published: publish ? true : all[idx].published
      };
      saveAll(all);
      selectedId = editingId;
    }

    closeModal();
    renderList();
    select(selectedId);
  }

  // --------- Actions ----------
  function togglePublish() {
    if (!isEditor()) return;

    const all = loadAll();
    const idx = all.findIndex(x => x.id === selectedId);
    if (idx === -1) return;

    all[idx].published = !all[idx].published;
    all[idx].updatedAt = Date.now();
    saveAll(all);

    renderList();
    select(selectedId);
  }

  function deleteLetter() {
    if (!isEditor()) return;

    const all = loadAll();
    const letter = all.find(x => x.id === selectedId);
    if (!letter) return;

    const ok = confirm(`Deletar a carta "${letter.title || "Sem título"}"?`);
    if (!ok) return;

    const next = all.filter(x => x.id !== selectedId);
    saveAll(next);

    selectedId = null;
    renderList();
  }

  // --------- Auto refresh ----------
  function snapshot(list) {
    // snapshot só do que importa pra render (reduz re-render)
    const minimal = list
      .slice()
      .sort((a,b)=> (b.createdAt||0)-(a.createdAt||0))
      .map(x => [x.id, x.title, x.updatedAt, x.published].join("|"))
      .join(";");
    return minimal;
  }

  function autoRefresh() {
    const all = loadAll();
    const snap = snapshot(all);
    if (snap !== lastSnapshot) {
      lastSnapshot = snap;

      // tenta manter a seleção se ainda existir
      const exists = selectedId && all.some(x => x.id === selectedId);
      renderList();
      if (exists) select(selectedId);
    }
  }

  // --------- Bind ----------
  function bind() {
    // Nota pra leitora
    if (els.readerNote) els.readerNote.style.display = isEditor() ? "none" : "block";

    // Listeners
    els.search?.addEventListener("input", () => {
      renderList();
      if (selectedId) select(selectedId);
    });

    els.refresh?.addEventListener("click", () => {
      autoRefresh();
    });

    els.newBtn?.addEventListener("click", () => openModal("new"));
    els.closeModal?.addEventListener("click", closeModal);

    // fechar modal clicando fora
    els.modal?.addEventListener("click", (e) => {
      if (e.target === els.modal) closeModal();
    });

    // salvar
    els.saveDraft?.addEventListener("click", () => upsertLetter({ publish: false }));
    els.savePublish?.addEventListener("click", () => upsertLetter({ publish: true }));

    // ações
    els.editBtn?.addEventListener("click", () => openModal("edit"));
    els.togglePublishBtn?.addEventListener("click", togglePublish);
    els.deleteBtn?.addEventListener("click", deleteLetter);

    // Atalho: se veio com #new
    if (location.hash === "#new" && isEditor()) {
      setTimeout(() => openModal("new"), 150);
    }

    // Primeira render
    const all = loadAll();
    lastSnapshot = snapshot(all);
    renderList();

    // Auto refresh
    setInterval(autoRefresh, REFRESH_MS);
  }

  document.addEventListener("DOMContentLoaded", bind);
})();
