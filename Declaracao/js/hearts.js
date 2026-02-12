/* =========================================================
   hearts.js
   Chuva de corações global
   - Cria corações com posições/velocidades variadas
   - Não atrapalha clique (pointer-events none)
   - Respeita prefers-reduced-motion
   ========================================================= */

(() => {
  const LAYER_ID = "hearts-layer";

  // Config (você pode ajustar)
  const CONFIG = {
    intervalMs: 220,        // menor = mais corações
    maxHearts: 42,          // limite na tela (performance)
    emojis: ["💖","💗","💘","💝","💕","💞","❤️","💜"],
    driftMin: -60,          // desvio horizontal (px)
    driftMax:  60,
    durationMin: 5500,      // duração queda (ms)
    durationMax: 10500,
  };

  // Se o usuário prefere reduzir animações, não roda
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) return;

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function ensureLayer() {
    let layer = document.getElementById(LAYER_ID);
    if (!layer) {
      layer = document.createElement("div");
      layer.id = LAYER_ID;
      layer.setAttribute("aria-hidden", "true");
      document.body.appendChild(layer);
    }
    return layer;
  }

  function createHeart(layer) {
    // Limite de corações na tela
    if (layer.childElementCount >= CONFIG.maxHearts) return;

    const heart = document.createElement("div");
    heart.className = "heart";
    heart.textContent = pick(CONFIG.emojis);

    // posição horizontal inicial
    const left = rand(0, 100); // vw
    heart.style.left = left + "vw";

    // drift e rotação (CSS vars)
    const drift = rand(CONFIG.driftMin, CONFIG.driftMax);
    const rot = rand(120, 420);
    const op = rand(0.35, 0.85);

    heart.style.setProperty("--drift", drift + "px");
    heart.style.setProperty("--rot", rot + "deg");
    heart.style.setProperty("--op", op);

    // variação de tamanho e opacidade (classes)
    const sizeRoll = Math.random();
    if (sizeRoll < 0.28) heart.classList.add("is-small");
    else if (sizeRoll > 0.80) heart.classList.add("is-big");

    const opRoll = Math.random();
    if (opRoll < 0.25) heart.classList.add("is-soft");
    else if (opRoll > 0.78) heart.classList.add("is-strong");

    // duração aleatória
    const duration = Math.floor(rand(CONFIG.durationMin, CONFIG.durationMax));
    heart.style.animationDuration = duration + "ms";

    // “x” inicial (pra animar com var)
    heart.style.setProperty("--x", "0px");

    // remove quando terminar
    heart.addEventListener("animationend", () => {
      heart.remove();
    });

    layer.appendChild(heart);
  }

  function start() {
    const layer = ensureLayer();

    // Se a guia perde foco, reduz quantidade (economia)
    let interval = CONFIG.intervalMs;

    const tick = () => createHeart(layer);
    let timer = setInterval(tick, interval);

    document.addEventListener("visibilitychange", () => {
      clearInterval(timer);
      interval = document.hidden ? Math.max(CONFIG.intervalMs * 2, 450) : CONFIG.intervalMs;
      timer = setInterval(tick, interval);
    });

    // cria alguns no começo pra já aparecer bonito
    for (let i = 0; i < 10; i++) {
      setTimeout(() => createHeart(layer), i * 80);
    }
  }

  // Garante que rode depois do DOM
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
