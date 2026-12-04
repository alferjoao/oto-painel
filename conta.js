// Conta do OTO: cada pessoa cria a sua (fica salva só no navegador dela) e responde perguntas para o OTO se adaptar.
(function () {
  const CKEY = "otoPainel.conta";
  const USOS = [
    ["anuncios", "📈", "Gerenciar anúncios", "Contas de Meta Ads, relatórios e tarefas"],
    ["estudos", "📚", "Estudos", "Planos de estudo, resumos e revisão"],
    ["codigo", "💻", "Programação", "Explicar código, achar bugs, ideias de projeto"],
    ["financas", "💰", "Finanças", "Organizar gastos e entender investimentos"],
    ["carros", "🚗", "Carros", "Comparar modelos e preços"],
    ["diversao", "🎬", "Diversão", "Filmes, séries, música e jogos"],
    ["saude", "🏃", "Saúde e treino", "Rotina, treinos e hábitos"],
    ["carreira", "🎯", "Carreira", "Currículo, vagas e entrevistas"],
  ];
  const TONS = [
    ["descontraido", "😄", "Descontraído", "Papo leve, com humor"],
    ["direto", "⚡", "Direto ao ponto", "Respostas curtas e objetivas"],
    ["formal", "🎩", "Formal", "Educado e profissional"],
  ];
  const SUGESTOES = {
    estudos: ["Monta um plano de estudo pra hoje", "Me ajuda a revisar com perguntas"],
    codigo: ["Me explica arrow functions em JS", "Ideia de projeto pro portfólio"],
    financas: ["Tesouro Selic ou CDB?", "Como organizar meus gastos?"],
    carros: ["Carro bom até 60 mil?", "Elétrico ou flex hoje?"],
    diversao: ["Indica uma série boa", "Me conta uma curiosidade"],
    saude: ["Treino de 20 min em casa", "Dicas pra dormir melhor"],
    carreira: ["Revisa meu resumo profissional", "Perguntas comuns de entrevista"],
    anuncios: ["Como baixar o custo por compra?", "Ideias de criativo para anúncio"],
  };

  const conta = () => { try { const c = JSON.parse(localStorage.getItem(CKEY)); return c && c.nome ? c : null; } catch { return null; } };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Link de importação: #/importar/<base64 do JSON da conta> já deixa a conta pronta neste navegador.
  const imp = location.hash.match(/^#\/importar\/(.+)$/);
  if (imp) {
    try {
      const c = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(imp[1])))));
      if (c && c.nome && Array.isArray(c.usos)) localStorage.setItem(CKEY, JSON.stringify({
        nome: String(c.nome).slice(0, 30), usos: c.usos.map(String).filter(u => USOS.some(x => x[0] === u)),
        tom: TONS.some(t => t[0] === c.tom) ? c.tom : "descontraido", sobre: String(c.sobre || "").slice(0, 160) }));
    } catch { /* link quebrado: segue para criar conta */ }
    history.replaceState(null, "", "#/perfis");
  }
  window.otoConta = conta;
  window.otoSugestoes = () => {
    const usos = conta()?.usos || [];
    const s = usos.flatMap(u => SUGESTOES[u] || []);
    return (s.length ? s : SUGESTOES.diversao.concat(SUGESTOES.estudos)).slice(0, 6);
  };
  window.otoPerfilIA = () => {
    const c = conta(); if (!c) return "";
    const usos = USOS.filter(u => c.usos.includes(u[0])).map(u => u[2].toLowerCase()).join(", ") || "assuntos variados";
    const tom = { descontraido: "descontraído e bem-humorado", direto: "direto, curto e objetivo", formal: "formal e educado" }[c.tom] || "descontraído";
    return `Você está falando com ${c.nome}. ${c.nome} usa o OTO principalmente para: ${usos}.${c.sobre ? ` Sobre ${c.nome}: ${c.sobre}.` : ""} Tom: ${tom}. Chame a pessoa pelo nome.`;
  };

  // Tela de criação/edição da conta, em passos
  window.renderCriar = function (main, pronto) {
    const atual = conta() || { nome: "", usos: [], tom: "descontraido", sobre: "" };
    const d = { ...atual, usos: [...atual.usos] };
    let passo = 0;
    const chips = (lista, nomeCampo, multi) => `<div class="cgrid">${lista.map(([id, ico, nome, desc]) => {
      const on = multi ? d.usos.includes(id) : d.tom === id;
      return `<button type="button" class="cchip${on ? " on" : ""}" data-${nomeCampo}="${id}" aria-pressed="${on}"><span aria-hidden="true">${ico}</span><b>${nome}</b><small>${desc}</small></button>`;
    }).join("")}</div>`;
    const PASSOS = [
      () => `<h1>Bem-vindo ao OTO</h1><p class="csub">Seu assistente pessoal. Vamos criar sua conta: são só 3 perguntas.</p>
        <label class="clabel" for="cNome">Como quer ser chamado?</label>
        <input id="cNome" class="cinput" maxlength="30" autocomplete="given-name" value="${esc(d.nome)}" placeholder="Seu nome ou apelido">
        <p class="cerr" id="cErr" hidden>Digite um nome para continuar.</p>`,
      () => `<h1>Pra que você vai usar o OTO?</h1><p class="csub">Escolha quantos quiser. Ele adapta as sugestões e o jeito de ajudar.</p>${chips(USOS, "uso", true)}
        <p class="cerr" id="cErr" hidden>Escolha pelo menos um.</p>`,
      () => `<h1>Como o OTO deve falar com você?</h1><p class="csub">Dá para mudar depois.</p>${chips(TONS, "tom", false)}
        <label class="clabel" for="cSobre">Quer contar algo sobre você? <small>(opcional)</small></label>
        <input id="cSobre" class="cinput" maxlength="160" value="${esc(d.sobre || "")}" placeholder="Ex: estudo engenharia e quero trabalhar fora do país">`,
    ];
    const desenha = () => {
      main.innerHTML = `<section class="criar"><div class="cbox" key="${passo}">
        <div class="cdots" aria-label="Passo ${passo + 1} de 3">${[0, 1, 2].map(i => `<span class="${i <= passo ? "on" : ""}"></span>`).join("")}</div>
        ${PASSOS[passo]()}
        <div class="cnav">${passo ? `<button type="button" class="btn ghost" id="cVolta">Voltar</button>` : "<span></span>"}
          <button type="button" class="btn primary" id="cVai">${passo === 2 ? "Criar meu OTO" : "Continuar"}</button></div></div></section>`;
      const nome = main.querySelector("#cNome"); if (nome) { nome.focus(); nome.onkeydown = e => { if (e.key === "Enter") avanca(); }; }
      main.querySelectorAll("[data-uso]").forEach(b => b.onclick = () => {
        const id = b.dataset.uso; d.usos = d.usos.includes(id) ? d.usos.filter(u => u !== id) : [...d.usos, id];
        b.classList.toggle("on"); b.setAttribute("aria-pressed", b.classList.contains("on"));
      });
      main.querySelectorAll("[data-tom]").forEach(b => b.onclick = () => {
        d.tom = b.dataset.tom; main.querySelectorAll("[data-tom]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
      });
      main.querySelector("#cVai").onclick = avanca;
      const v = main.querySelector("#cVolta"); if (v) v.onclick = () => { guarda(); passo--; desenha(); };
    };
    const guarda = () => {
      const n = main.querySelector("#cNome"); if (n) d.nome = n.value.trim();
      const s = main.querySelector("#cSobre"); if (s) d.sobre = s.value.trim();
    };
    const erro = () => { main.querySelector("#cErr").hidden = false; };
    const avanca = () => {
      guarda();
      if (passo === 0 && !d.nome) return erro();
      if (passo === 1 && !d.usos.length) return erro();
      if (passo < 2) { passo++; return desenha(); }
      localStorage.setItem(CKEY, JSON.stringify(d));
      pronto();
    };
    desenha();
  };
})();
