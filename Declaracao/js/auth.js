/* =========================================================
   auth.js
   - Login (JoaoVictor / Alexya)
   - Permissões: editor vs reader
   - Proteção de páginas (se não logar, volta pro login)
   - Helpers: logout, isEditor, etc.
   ========================================================= */

(() => {
  // ====== CONFIG DO LOGIN ======
  // Obs: em site só com HTML/JS, isso fica visível no código.
  // Para algo 100% seguro, precisa de backend. (Mas pra site “só de vocês”, ok.)
  const USERS = [
    { username: "JoaoVictor", password: "07/01/2026", role: "editor", displayName: "João Victor" },
    { username: "Alexya",     password: "07/01/2026", role: "reader", displayName: "Alexya" }
  ];

  const STORAGE_KEY = "love_site_session_v1";

  // ====== SESSION HELPERS ======
  function setSession(session) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearSession() {
    localStorage.removeItem(STORAGE_KEY);
  }

  function isEditor() {
    const s = getSession();
    return !!s && s.role === "editor";
  }

  function isReader() {
    const s = getSession();
    return !!s && s.role === "reader";
  }

  function logout() {
    clearSession();
    // Estamos dentro de /pages, então o login é index.html
    window.location.href = "index.html";
  }

  // Expor helpers globalmente (pra você usar em outros JS)
  window.Auth = {
    getSession,
    setSession,
    clearSession,
    isEditor,
    isReader,
    logout
  };

  // ====== UI HELPERS ======
  function applyRoleVisibility() {
    // Tudo que tiver data-editor-only só aparece pro editor
    document.querySelectorAll("[data-editor-only]").forEach((el) => {
      el.classList.toggle("hidden", !isEditor());
    });

    // Tudo que tiver data-reader-only só aparece pra leitora (raramente útil)
    document.querySelectorAll("[data-reader-only]").forEach((el) => {
      el.classList.toggle("hidden", !isReader());
    });

    // Preenche elementos com o nome do usuário
    const s = getSession();
    document.querySelectorAll("[data-user-name]").forEach((el) => {
      el.textContent = s?.displayName || s?.username || "";
    });

    // Preenche elementos com o role
    document.querySelectorAll("[data-user-role]").forEach((el) => {
      el.textContent = s?.role || "";
    });
  }

  // ====== PAGE GUARD ======
  function requireAuthIfNeeded() {
    const path = window.location.pathname.toLowerCase();
    const isLoginPage = path.endsWith("/index.html") || path.endsWith("/pages/index.html") || path.endsWith("/pages/") || path.endsWith("/index.html");

    const session = getSession();

    if (!session && !isLoginPage) {
      // Se tentar abrir home/cartas/momentos sem sessão → volta pro login
      window.location.href = "index.html";
      return;
    }

    // Se já está logado e abriu o login, manda pra home
    if (session && isLoginPage) {
      window.location.href = "home.html";
      return;
    }

    // Ajusta o que aparece na página, conforme role
    applyRoleVisibility();
  }

  // ====== LOGIN HANDLER (apenas na página index.html) ======
  function setupLoginForm() {
    const form = document.getElementById("loginForm");
    if (!form) return; // não está na página de login

    const userEl = document.getElementById("username");
    const passEl = document.getElementById("password");
    const errorBox = document.getElementById("errorBox");

    form.addEventListener("submit", (e) => {
      e.preventDefault();

      const username = (userEl.value || "").trim();
      const password = (passEl.value || "").trim();

      const found = USERS.find(u => u.username === username && u.password === password);

      if (!found) {
        if (errorBox) errorBox.classList.add("show");
        return;
      }

      if (errorBox) errorBox.classList.remove("show");

      setSession({
        username: found.username,
        displayName: found.displayName,
        role: found.role,
        createdAt: Date.now()
      });

      // Vai pra home (todas páginas estão dentro de /pages)
      window.location.href = "home.html";
    });
  }

  // ====== LOGOUT BUTTON HOOK ======
  function setupLogoutButtons() {
    // Qualquer elemento com data-logout chama logout()
    document.querySelectorAll("[data-logout]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        logout();
      });
    });
  }

  // ====== INIT ======
  document.addEventListener("DOMContentLoaded", () => {
    requireAuthIfNeeded();
    setupLoginForm();
    setupLogoutButtons();
  });
})();
