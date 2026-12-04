// 100 avatares em pixel art, gerados por código (16x16). avatarSVG(n) com n de 0 a 99.
(function () {
  const PELE = ["#f6d3b3", "#eab98f", "#d39a6a", "#b0784a", "#8a5634", "#5e3a22"];
  const CABELO = ["#2b1b12", "#5a3417", "#8b5a2b", "#d9a441", "#f0d68a", "#c4502a", "#1c1c1c", "#9aa0a6", "#3b2f6b", "#e05a8a"];
  const ROUPA = ["#2f7cff", "#14b8a6", "#e11d48", "#f59e0b", "#7c3aed", "#16a34a", "#334155", "#f472b6", "#0ea5e9", "#a16207"];
  const FUNDO = ["#1e293b", "#1f2a44", "#2a1f3d", "#1d3330", "#3a2323", "#2b2b2b"];
  const ESTILOS = 6; // curto, longo, coque, black power, raspado, espetado

  // Cada avatar vira uma combinação única de traços (n -> estilo, cabelo, pele, roupa, extras).
  function tracos(n) {
    const estilo = n % ESTILOS, r = Math.floor(n / ESTILOS); // r: 0..16
    const cabelo = r % CABELO.length;
    const roupa = (r + Math.floor(r / 10) * 3 + estilo) % ROUPA.length; // garante combinação única
    const pele = (n * 7 + r) % PELE.length;
    const oculos = n % 4 === 1 || n % 9 === 0;
    const barba = estilo !== 1 && estilo !== 2 && n % 5 === 2;
    const brinco = (estilo === 1 || estilo === 2) && n % 3 === 0;
    return { estilo, cabelo: CABELO[cabelo], pele: PELE[pele], roupa: ROUPA[roupa], fundo: FUNDO[n % FUNDO.length], oculos, barba, brinco };
  }

  function grade(t) {
    const g = Array.from({ length: 16 }, () => Array(16).fill(null));
    const pinta = (r0, r1, c0, c1, cor) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (r >= 0 && r < 16 && c >= 0 && c < 16) g[r][c] = cor; };
    const H = t.cabelo, S = t.pele;
    if (t.estilo === 1) pinta(3, 14, 3, 12, H);            // cabelo longo atrás
    if (t.estilo === 3) pinta(1, 10, 2, 13, H);            // black power
    pinta(13, 15, 2, 13, t.roupa); pinta(13, 13, 6, 9, S);  // ombros e pescoço
    pinta(4, 12, 4, 11, S);                                 // rosto
    pinta(7, 8, 3, 3, S); pinta(7, 8, 12, 12, S);           // orelhas
    if (t.estilo === 0) { pinta(2, 4, 4, 11, H); pinta(4, 6, 4, 4, H); pinta(4, 6, 11, 11, H); }
    if (t.estilo === 1) pinta(2, 4, 4, 11, H);
    if (t.estilo === 2) { pinta(0, 1, 6, 9, H); pinta(2, 4, 4, 11, H); }
    if (t.estilo === 3) pinta(1, 4, 3, 12, H);
    if (t.estilo === 4) pinta(3, 3, 5, 10, H);
    if (t.estilo === 5) { pinta(3, 4, 4, 11, H); [5, 7, 9, 11].forEach(c => pinta(1, 2, c - 1, c - 1, H)); }
    pinta(6, 6, 5, 6, H); pinta(6, 6, 9, 10, H);            // sobrancelhas
    pinta(8, 8, 6, 6, "#1a1a1a"); pinta(8, 8, 9, 9, "#1a1a1a"); // olhos
    pinta(7, 7, 6, 6, "#ffffff"); pinta(7, 7, 9, 9, "#ffffff");
    if (t.barba) pinta(10, 12, 4, 11, H);
    pinta(11, 11, 6, 9, t.barba ? "#f1f1f1" : "#c2410c");    // boca
    if (t.oculos) { pinta(7, 7, 5, 10, "#111"); [5, 7, 8, 10].forEach(c => pinta(8, 8, c, c, "#111")); pinta(9, 9, 5, 6, "#111"); pinta(9, 9, 9, 10, "#111"); }
    if (t.brinco) pinta(9, 9, 3, 3, "#facc15");
    return g;
  }

  window.avatarSVG = function (n) {
    const t = tracos(((n % 100) + 100) % 100), g = grade(t);
    let rects = "";
    g.forEach((row, r) => row.forEach((cor, c) => { if (cor) rects += `<rect x="${c}" y="${r}" width="1" height="1" fill="${cor}"/>`; }));
    return `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg"><rect width="16" height="16" fill="${t.fundo}"/>${rects}</svg>`;
  };
  window.AVATARES = 100;

  // Autoteste: os 100 avatares têm que ser todos diferentes.
  const vistos = new Set(Array.from({ length: 100 }, (_, i) => window.avatarSVG(i)));
  console.assert(vistos.size === 100, `avatares repetidos: ${100 - vistos.size}`);
})();
