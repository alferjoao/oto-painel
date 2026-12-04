// 100 avatares 3D: personagens do Fluent Emoji da Microsoft (licença MIT), 10 profissões x homem/mulher x 5 tons de pele.
(function () {
  const BASE = "https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/";
  const PROF = ["technologist", "artist", "astronaut", "cook", "scientist", "student", "singer", "firefighter", "pilot", "detective"];
  const PELE = ["Light", "Medium-Light", "Medium", "Medium-Dark", "Dark"];
  const FUNDO = ["#2f7cff", "#14b8a6", "#e11d48", "#f59e0b", "#7c3aed", "#0ea5e9", "#16a34a", "#f472b6"];
  const lista = [];
  PROF.forEach(p => ["Man", "Woman"].forEach(g => PELE.forEach(s =>
    lista.push(`${BASE}${g}%20${p}/${s}/3D/${g.toLowerCase()}_${p}_3d_${s.toLowerCase()}.png`))));
  // Embaralha de forma fixa para a galeria não ficar agrupada por profissão
  const ordem = lista.map((u, i) => [((i * 37) % 100), u]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

  window.AVATARES = ordem.length;
  window.avatarSVG = n => {
    const i = ((n % 100) + 100) % 100, c = FUNDO[i % FUNDO.length];
    return `<span class="av3d" style="--bg:${c}"><img src="${ordem[i]}" alt="" loading="lazy" decoding="async"></span>`;
  };
  console.assert(new Set(ordem).size === 100, "avatares repetidos");
})();
