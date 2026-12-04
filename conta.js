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

  // Campo de senha com botão de mostrar/ocultar
  const campoSenha = (id, auto, rotulo) => `<label class="clabel" for="${id}">${rotulo}</label>
    <div class="senha"><input id="${id}" class="cinput" type="password" autocomplete="${auto}" minlength="8" maxlength="200" required>
    <button type="button" class="olho" data-olho="${id}" aria-label="Mostrar senha" aria-pressed="false">👁</button></div>`;
  const ligaOlhos = main => main.querySelectorAll("[data-olho]").forEach(b => b.onclick = () => {
    const i = main.querySelector("#" + b.dataset.olho), ver = i.type === "password";
    i.type = ver ? "text" : "password"; b.setAttribute("aria-pressed", ver); b.setAttribute("aria-label", ver ? "Ocultar senha" : "Mostrar senha");
  });
  const entra = (r, pronto) => {
    localStorage.setItem(TKEY, r.token); localStorage.removeItem(PKEY);
    if (r.conta) localStorage.setItem(CKEY, JSON.stringify(r.conta)); else localStorage.removeItem(CKEY);
    pronto();
  };

  // Mostra o código de recuperação uma única vez
  function telaCodigo(main, codigo, titulo, depois) {
    main.innerHTML = `<section class="criar login"><div class="cbox lbox">
      <h1>${titulo}</h1>
      <p class="csub">Guarde este <b>código de recuperação</b> num lugar seguro (anote ou salve no gerenciador de senhas). É com ele que você troca a senha se esquecer. Ele só aparece agora.</p>
      <div class="codigo" id="cod">${esc(codigo)}</div>
      <button type="button" class="btn ghost" id="copia">Copiar código</button>
      <label class="ccheck"><input type="checkbox" id="guardei"> Guardei o código</label>
      <button type="button" class="btn primary lbtn" id="seguir" disabled>Continuar</button></div></section>`;
    main.querySelector("#copia").onclick = async e => { try { await navigator.clipboard.writeText(codigo); e.target.textContent = "Copiado ✓"; } catch { e.target.textContent = "Selecione e copie"; } };
    main.querySelector("#guardei").onchange = e => { main.querySelector("#seguir").disabled = !e.target.checked; };
    main.querySelector("#seguir").onclick = depois;
  }

  // Tela de entrar / criar acesso / esqueci a senha
  window.renderEntrar = function (main, pronto) {
    let modo = "entrar";
    const TIT = { entrar: "Entrar", cadastrar: "Criar acesso", recuperar: "Esqueci minha senha" };
    const desenha = () => {
      main.innerHTML = `<section class="criar login"><div class="intro-logo mini" aria-hidden="true">OTO</div><form class="cbox lbox" novalidate>
        <h1>${TIT[modo]}</h1>
        ${modo === "recuperar" ? `<p class="csub">Use o código de recuperação que você recebeu ao criar o acesso.</p>` : ""}
        <label class="clabel" for="lEmail">E-mail</label>
        <input id="lEmail" class="cinput" type="email" autocomplete="email" maxlength="254" required>
        ${modo === "recuperar" ? `<label class="clabel" for="lCod">Código de recuperação</label>
          <input id="lCod" class="cinput" autocomplete="one-time-code" maxlength="24" placeholder="XXXX-XXXX-XXXX-XXXX" required>
          ${campoSenha("lSenha", "new-password", "Nova senha <small>(mínimo 8 caracteres)</small>")}`
        : campoSenha("lSenha", modo === "cadastrar" ? "new-password" : "current-password", `Senha ${modo === "cadastrar" ? "<small>(mínimo 8 caracteres)</small>" : ""}`)}
        <p class="cerr" id="cErr" role="alert" hidden></p>
        <button class="btn primary lbtn" type="submit">${TIT[modo] === "Esqueci minha senha" ? "Trocar senha" : TIT[modo]}</button>
        ${modo === "entrar" ? `<p class="ltroca"><button type="button" class="link-btn" data-modo="recuperar">Esqueci minha senha</button></p>` : ""}
        <p class="ltroca">${modo === "entrar" ? `Novo por aqui? <button type="button" class="link-btn" data-modo="cadastrar">Criar acesso agora</button>`
          : `Já tem acesso? <button type="button" class="link-btn" data-modo="entrar">Entrar</button>`}</p>
      </form></section>`;
      main.querySelector("#lEmail").focus();
      ligaOlhos(main);
      main.querySelectorAll("[data-modo]").forEach(b => b.onclick = () => { modo = b.dataset.modo; desenha(); });
      main.querySelector("form").onsubmit = async e => {
        e.preventDefault();
        const btn = main.querySelector(".lbtn"), erro = main.querySelector("#cErr"), txt = btn.textContent;
        const senha = main.querySelector("#lSenha").value;
        if ((modo !== "entrar") && senha.length < 8) { erro.textContent = "A senha precisa ter pelo menos 8 caracteres."; erro.hidden = false; return; }
        btn.disabled = true; btn.textContent = "Aguarde…"; erro.hidden = true;
        const email = main.querySelector("#lEmail").value;
        const dados = modo === "recuperar" ? { email, codigo: main.querySelector("#lCod").value, nova: senha } : { email, senha };
        const r = await api(modo, "POST", dados).catch(() => ({ erro: "Sem conexão. Tente de novo." }));
        if (!r.token) { erro.textContent = r.erro || "Não deu certo. Tente de novo."; erro.hidden = false; btn.disabled = false; btn.textContent = txt; return; }
        if (r.codigo) telaCodigo(main, r.codigo, modo === "cadastrar" ? "Acesso criado!" : "Senha trocada!", () => entra(r, pronto));
        else entra(r, pronto);
      };
    };
    desenha();
  };

  // Conta e segurança: trocar senha, novo código, sair de todos os aparelhos, excluir conta
  window.renderSeguranca = function (main, voltar) {
    main.innerHTML = `<section class="criar"><div class="cbox">
      <h1>Conta e segurança</h1><p class="csub">Acesso de ${esc(conta()?.nome || "")}.</p>
      <form class="sbloco" id="fSenha" novalidate><h2>Trocar senha</h2>
        ${campoSenha("sAtual", "current-password", "Senha atual")}${campoSenha("sNova", "new-password", "Nova senha <small>(mínimo 8 caracteres)</small>")}
        <p class="cerr" hidden></p><button class="btn primary">Trocar senha</button></form>
      <form class="sbloco" id="fCod" novalidate><h2>Código de recuperação</h2>
        <p class="csub">Gere um novo se perdeu o antigo. O anterior deixa de valer.</p>
        ${campoSenha("cSenha", "current-password", "Sua senha")}<p class="cerr" hidden></p><button class="btn ghost">Gerar novo código</button></form>
      <div class="sbloco"><h2>Aparelhos</h2><p class="csub">Encerra o acesso em todos os outros aparelhos e navegadores.</p>
        <p class="cerr" hidden></p><button type="button" class="btn ghost" id="sTodos">Sair de todos os aparelhos</button></div>
      <form class="sbloco perigo" id="fDel" novalidate><h2>Excluir conta</h2>
        <p class="csub">Apaga seu acesso, seus perfis e configurações do servidor. Não dá para desfazer.</p>
        ${campoSenha("dSenha", "current-password", "Sua senha")}<p class="cerr" hidden></p><button class="btn danger-ghost">Excluir minha conta</button></form>
      <div class="cnav"><button type="button" class="btn ghost" id="sVolta">Voltar</button><span></span></div></div></section>`;
    ligaOlhos(main);
    const msg = (el, t, ok) => { const p = el.querySelector(".cerr"); p.textContent = t; p.hidden = false; p.classList.toggle("ok", !!ok); };
    const envia = async (form, rota, dados) => {
      const b = form.querySelector("button:not(.olho)"); b.disabled = true;
      const r = await api(rota, "POST", dados).catch(() => ({ erro: "Sem conexão." }));
      b.disabled = false;
      if (r.status === 401 && /Sessão/.test(r.erro || "")) { otoSair(); return null; }
      if (r.erro) { msg(form, r.erro); return null; }
      return r;
    };
    main.querySelector("#fSenha").onsubmit = async e => {
      e.preventDefault(); const f = e.target, nova = f.querySelector("#sNova").value;
      if (nova.length < 8) return msg(f, "A nova senha precisa ter pelo menos 8 caracteres.");
      const r = await envia(f, "senha", { atual: f.querySelector("#sAtual").value, nova });
      if (r) { localStorage.setItem(TKEY, r.token); f.reset(); msg(f, "Senha trocada. Os outros aparelhos foram desconectados.", true); }
    };
    main.querySelector("#fCod").onsubmit = async e => {
      e.preventDefault(); const r = await envia(e.target, "codigo", { senha: e.target.querySelector("#cSenha").value });
      if (r) telaCodigo(main, r.codigo, "Novo código gerado", () => window.renderSeguranca(main, voltar));
    };
    main.querySelector("#sTodos").onclick = async e => {
      const bloco = e.target.closest(".sbloco"), r = await envia(bloco, "sair-todos", {});
      if (r) { localStorage.setItem(TKEY, r.token); msg(bloco, "Pronto: só este aparelho continua conectado.", true); }
    };
    main.querySelector("#fDel").onsubmit = async e => {
      e.preventDefault();
      if (!confirm("Excluir sua conta do OTO? Isso apaga tudo e não pode ser desfeito.")) return;
      const r = await envia(e.target, "excluir", { senha: e.target.querySelector("#dSenha").value });
      if (r) { otoSair(); }
    };
    main.querySelector("#sVolta").onclick = voltar;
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
