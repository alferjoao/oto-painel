// Conta do OTO: cada pessoa cria a sua (salva só no navegador dela) e até 3 perfis, cada um com seu propósito.
(function () {
  const CKEY = "otoPainel.conta", PKEY = "otoPainel.perfil", MAX = 3;
  const USOS = [
    ["pesquisas", "🔎", "Pesquisas", "Buscar e entender qualquer assunto"],
    ["estudos", "📚", "Estudos", "Planos de estudo, resumos e revisão"],
    ["codigo", "💻", "Programação", "Explicar código, achar bugs, ideias"],
    ["financas", "💰", "Finanças", "Gastos e investimentos"],
    ["carreira", "🎯", "Carreira", "Currículo, vagas e entrevistas"],
    ["diversao", "🎬", "Diversão", "Filmes, séries, música e jogos"],
    ["carros", "🚗", "Carros", "Comparar modelos e preços"],
    ["saude", "🏃", "Saúde e treino", "Rotina, treinos e hábitos"],
    ["anuncios", "📈", "Gerenciar anúncios", "Contas de Meta Ads, relatórios e tarefas"],
  ];
  const TONS = [
    ["descontraido", "😄", "Descontraído", "Papo leve, com humor"],
    ["direto", "⚡", "Direto ao ponto", "Respostas curtas e objetivas"],
    ["formal", "🎩", "Formal", "Educado e profissional"],
  ];
  const SUGESTOES = {
    pesquisas: ["Pesquisa sobre buracos negros", "Qual a melhor época pra viajar pro Chile?"],
    estudos: ["Monta um plano de estudo pra hoje", "Me ajuda a revisar com perguntas"],
    codigo: ["Me explica arrow functions em JS", "Ideia de projeto pro portfólio"],
    financas: ["Tesouro Selic ou CDB?", "Como organizar meus gastos?"],
    carros: ["Carro bom até 60 mil?", "Elétrico ou flex hoje?"],
    diversao: ["Indica uma série boa", "Me conta uma curiosidade"],
    saude: ["Treino de 20 min em casa", "Dicas pra dormir melhor"],
    carreira: ["Revisa meu resumo profissional", "Perguntas comuns de entrevista"],
    anuncios: ["Como baixar o custo por compra?", "Ideias de criativo para anúncio"],
  };
  const okUso = u => USOS.some(x => x[0] === u);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Na Netlify há login de verdade: a conta fica no servidor e este navegador guarda uma cópia.
  const TKEY = "otoPainel.token", NUVEM = location.hostname.endsWith(".netlify.app");
  const token = () => localStorage.getItem(TKEY);
  const api = (rota, metodo, dados) => fetch("/api/" + rota, { method: metodo,
    headers: { "Content-Type": "application/json", ...(token() ? { Authorization: "Bearer " + token() } : {}) },
    body: dados ? JSON.stringify(dados) : undefined }).then(async r => ({ ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) }));
  const salva = c => {
    localStorage.setItem(CKEY, JSON.stringify(c));
    if (NUVEM && token()) api("conta", "PUT", { conta: c }).then(r => { if (r.status === 401) otoSair(); }).catch(() => {});
  };
  window.otoPrecisaLogin = () => NUVEM && !token();
  window.otoSair = () => { [TKEY, CKEY, PKEY].forEach(k => localStorage.removeItem(k)); location.hash = "#/entrar"; };
  window.otoTemLogin = NUVEM;

  // Lê a conta; contas do formato antigo (usos na conta) viram perfis.
  function conta() {
    let c; try { c = JSON.parse(localStorage.getItem(CKEY)); } catch { return null; }
    if (!c || !c.nome) return null;
    if (!Array.isArray(c.perfis)) {
      const usos = (c.usos || []).filter(okUso), resto = usos.filter(u => u !== "anuncios");
      c.perfis = [];
      if (usos.includes("anuncios")) c.perfis.push({ id: "trabalho", nome: "Trabalho", usos: ["anuncios"], av: 6 });
      c.perfis.push({ id: "pessoal", nome: "Pessoal", usos: resto.length ? resto : ["pesquisas"], av: 31 });
      delete c.usos; salva(c);
    }
    return c;
  }

  // Link de importação: #/importar/<base64 do JSON da conta>
  const imp = location.hash.match(/^#\/importar\/(.+)$/);
  if (imp) {
    try {
      const c = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(imp[1])))));
      if (c && c.nome) salva({ nome: String(c.nome).slice(0, 30), tom: TONS.some(t => t[0] === c.tom) ? c.tom : "descontraido",
        sobre: String(c.sobre || "").slice(0, 160), usos: Array.isArray(c.usos) ? c.usos.map(String) : [] });
    } catch { /* link quebrado: segue para criar conta */ }
    history.replaceState(null, "", "#/perfis");
  }

  const atual = () => { const c = conta(); return c?.perfis.find(p => p.id === localStorage.getItem(PKEY)) || null; };
  window.otoConta = conta;
  window.otoPerfil = atual;
  window.otoMaxPerfis = MAX;
  window.otoUsoNome = id => USOS.find(u => u[0] === id)?.[2] || id;
  window.otoSugestoes = () => {
    const s = (atual()?.usos || []).flatMap(u => SUGESTOES[u] || []);
    return (s.length ? s : SUGESTOES.pesquisas.concat(SUGESTOES.diversao)).slice(0, 6);
  };
  window.otoPerfilIA = () => {
    const c = conta(), p = atual(); if (!c) return "";
    const usos = USOS.filter(u => p?.usos.includes(u[0])).map(u => u[2].toLowerCase()).join(", ") || "assuntos variados";
    const tom = { descontraido: "descontraído e bem-humorado", direto: "direto, curto e objetivo", formal: "formal e educado" }[c.tom] || "descontraído";
    return `Você está falando com ${c.nome}, no perfil "${p?.nome || ""}", criado para: ${usos}.${c.sobre ? ` Sobre ${c.nome}: ${c.sobre}.` : ""} Tom: ${tom}. Chame a pessoa pelo nome.`;
  };

  const chips = (lista, campo, ativo) => `<div class="cgrid">${lista.map(([id, ico, nome, desc]) => {
    const on = ativo(id);
    return `<button type="button" class="cchip${on ? " on" : ""}" data-${campo}="${id}" aria-pressed="${on}"><span aria-hidden="true">${ico}</span><b>${nome}</b><small>${desc}</small></button>`;
  }).join("")}</div>`;
  const tela = (main, inner) => { main.innerHTML = `<section class="criar"><div class="cbox">${inner}</div></section>`; };

  // Tela de entrar / criar acesso (e-mail e senha)
  window.renderEntrar = function (main, pronto) {
    let cadastro = false;
    const desenha = () => {
      main.innerHTML = `<section class="criar login"><div class="intro-logo mini" aria-hidden="true">OTO</div><form class="cbox lbox" novalidate>
        <h1>${cadastro ? "Criar acesso" : "Entrar"}</h1>
        <label class="clabel" for="lEmail">E-mail</label>
        <input id="lEmail" class="cinput" type="email" autocomplete="email" required>
        <label class="clabel" for="lSenha">Senha ${cadastro ? "<small>(mínimo 8 caracteres)</small>" : ""}</label>
        <input id="lSenha" class="cinput" type="password" autocomplete="${cadastro ? "new-password" : "current-password"}" minlength="8" required>
        <p class="cerr" id="cErr" role="alert" hidden></p>
        <button class="btn primary lbtn" type="submit">${cadastro ? "Criar acesso" : "Entrar"}</button>
        <p class="ltroca">${cadastro ? "Já tem acesso?" : "Novo por aqui?"} <button type="button" class="link-btn" id="lTroca">${cadastro ? "Entrar" : "Criar acesso agora"}</button></p>
      </form></section>`;
      main.querySelector("#lEmail").focus();
      main.querySelector("#lTroca").onclick = () => { cadastro = !cadastro; desenha(); };
      main.querySelector("form").onsubmit = async e => {
        e.preventDefault();
        const btn = main.querySelector(".lbtn"), erro = main.querySelector("#cErr");
        btn.disabled = true; btn.textContent = "Aguarde…"; erro.hidden = true;
        const r = await api(cadastro ? "cadastrar" : "entrar", "POST",
          { email: main.querySelector("#lEmail").value, senha: main.querySelector("#lSenha").value }).catch(() => ({ erro: "Sem conexão. Tente de novo." }));
        if (!r.token) { erro.textContent = r.erro || "Não deu certo. Tente de novo."; erro.hidden = false; btn.disabled = false; btn.textContent = cadastro ? "Criar acesso" : "Entrar"; return; }
        localStorage.setItem(TKEY, r.token); localStorage.removeItem(PKEY);
        if (r.conta) localStorage.setItem(CKEY, JSON.stringify(r.conta)); else localStorage.removeItem(CKEY);
        pronto();
      };
    };
    desenha();
  };

  // Criação/edição da conta: nome e jeito de falar (2 passos)
  window.renderCriar = function (main, pronto) {
    const c0 = conta();
    const d = { nome: c0?.nome || "", tom: c0?.tom || "descontraido", sobre: c0?.sobre || "" };
    let passo = 0;
    const desenha = () => {
      tela(main, `<div class="cdots" aria-label="Passo ${passo + 1} de 2">${[0, 1].map(i => `<span class="${i <= passo ? "on" : ""}"></span>`).join("")}</div>
        ${passo === 0 ? `<h1>Bem-vindo ao OTO</h1><p class="csub">Seu assistente pessoal, que pesquisa sobre qualquer coisa. Vamos criar sua conta.</p>
          <label class="clabel" for="cNome">Como quer ser chamado?</label>
          <input id="cNome" class="cinput" maxlength="30" autocomplete="given-name" value="${esc(d.nome)}" placeholder="Seu nome ou apelido">
          <p class="cerr" id="cErr" hidden>Digite um nome para continuar.</p>`
        : `<h1>Como o OTO deve falar com você?</h1><p class="csub">Dá para mudar depois.</p>${chips(TONS, "tom", id => d.tom === id)}
          <label class="clabel" for="cSobre">Quer contar algo sobre você? <small>(opcional)</small></label>
          <input id="cSobre" class="cinput" maxlength="160" value="${esc(d.sobre)}" placeholder="Ex: estudo engenharia e quero trabalhar fora do país">`}
        <div class="cnav">${passo ? `<button type="button" class="btn ghost" id="cVolta">Voltar</button>` : "<span></span>"}
          <button type="button" class="btn primary" id="cVai">${passo ? (c0 ? "Salvar" : "Criar meu OTO") : "Continuar"}</button></div>`);
      const nome = main.querySelector("#cNome"); if (nome) { nome.focus(); nome.onkeydown = e => { if (e.key === "Enter") avanca(); }; }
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
    const avanca = () => {
      guarda();
      if (passo === 0 && !d.nome) { main.querySelector("#cErr").hidden = false; return; }
      if (passo === 0) { passo++; return desenha(); }
      salva({ ...d, perfis: c0?.perfis || [] });
      pronto();
    };
    desenha();
  };

  // Criar ou editar um perfil: nome, para que serve e avatar
  window.renderPerfilForm = function (main, id, pronto) {
    const c = conta(), velho = c.perfis.find(p => p.id === id);
    const d = velho ? { ...velho, usos: [...velho.usos] } : { id: "p" + Date.now().toString(36), nome: "", usos: [], av: Math.floor(Math.random() * AVATARES) };
    tela(main, `<h1>${velho ? "Editar perfil" : c.perfis.length ? "Novo perfil" : "Crie seu primeiro perfil"}</h1>
      <p class="csub">Cada perfil tem um propósito. O OTO adapta as sugestões a ele e pesquisa sobre qualquer assunto em todos.</p>
      <div class="pform-top"><button type="button" class="pform-av" id="pfAv" aria-label="Trocar avatar">${avatarSVG(d.av)}<span>Trocar</span></button>
        <div><label class="clabel" for="pfNome">Nome do perfil</label>
        <input id="pfNome" class="cinput" maxlength="20" value="${esc(d.nome)}" placeholder="Ex: Faculdade, Trabalho, Lazer"></div></div>
      <div class="avgrid pf-avs" id="pfAvs" hidden>${Array.from({ length: AVATARES }, (_, n) => `<button type="button" data-av="${n}" class="${n === d.av ? "on" : ""}" aria-label="Avatar ${n + 1}">${avatarSVG(n)}</button>`).join("")}</div>
      <label class="clabel">Para que será esse perfil? <small>(escolha quantos quiser)</small></label>
      ${chips(USOS, "uso", u => d.usos.includes(u))}
      <p class="cerr" id="cErr" hidden></p>
      <div class="cnav">${velho && c.perfis.length > 1 ? `<button type="button" class="btn danger-ghost" id="pfDel">Excluir perfil</button>` : c.perfis.length ? `<button type="button" class="btn ghost" id="pfCancel">Cancelar</button>` : "<span></span>"}
        <button type="button" class="btn primary" id="pfOk">${velho ? "Salvar" : "Criar perfil"}</button></div>`);
    const nome = main.querySelector("#pfNome"); nome.focus();
    main.querySelector("#pfAv").onclick = () => { const g = main.querySelector("#pfAvs"); g.hidden = !g.hidden; };
    main.querySelectorAll("#pfAvs [data-av]").forEach(b => b.onclick = () => {
      d.av = +b.dataset.av; main.querySelectorAll("#pfAvs [data-av]").forEach(x => x.classList.toggle("on", x === b));
      main.querySelector("#pfAv").innerHTML = avatarSVG(d.av) + "<span>Trocar</span>"; main.querySelector("#pfAvs").hidden = true;
    });
    main.querySelectorAll("[data-uso]").forEach(b => b.onclick = () => {
      const u = b.dataset.uso; d.usos = d.usos.includes(u) ? d.usos.filter(x => x !== u) : [...d.usos, u];
      b.classList.toggle("on"); b.setAttribute("aria-pressed", b.classList.contains("on"));
    });
    const erro = t => { const e = main.querySelector("#cErr"); e.textContent = t; e.hidden = false; };
    main.querySelector("#pfOk").onclick = () => {
      d.nome = nome.value.trim();
      if (!d.nome) return erro("Dê um nome ao perfil.");
      if (!d.usos.length) return erro("Escolha pelo menos um propósito.");
      const cc = conta();
      if (velho) cc.perfis = cc.perfis.map(p => p.id === d.id ? d : p);
      else if (cc.perfis.length >= MAX) return erro(`O máximo é ${MAX} perfis.`);
      else cc.perfis.push(d);
      salva(cc); pronto();
    };
    const cancel = main.querySelector("#pfCancel"); if (cancel) cancel.onclick = pronto;
    const del = main.querySelector("#pfDel");
    if (del) del.onclick = () => {
      if (!confirm(`Excluir o perfil "${d.nome}"?`)) return;
      const cc = conta(); cc.perfis = cc.perfis.filter(p => p.id !== d.id); salva(cc);
      if (localStorage.getItem(PKEY) === d.id) localStorage.removeItem(PKEY);
      pronto();
    };
  };
})();
