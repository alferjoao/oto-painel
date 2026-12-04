(() => {
  "use strict";
  const D = window.PAINEL_DATA;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const brl = n => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const int = n => Math.round(n).toLocaleString("pt-BR");
  const pct = n => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
  const x = n => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "x";
  const adsLink = id => `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${id}`;

  // ---------- Dados de contas ----------
  const accounts = D.contas.map(([name, id, spent, buys, value, impr, reach, clicks]) => {
    const cpa = buys ? spent / buys : null;
    let status;
    if (!spent) status = "off";
    else if (!buys || cpa > 20) status = "bad";
    else if (cpa > 10) status = "warn";
    else status = "ok";
    return {
      name, id, spent, buys, value, impr, reach, clicks, cpa, status,
      roas: spent ? value / spent : 0,
      cpm: impr ? spent / impr * 1000 : 0,
      ctr: impr ? clicks / impr * 100 : 0,
      cpc: clicks ? spent / clicks : 0,
    };
  });
  const STATUS = { ok: ["Bom", "b-ok"], warn: ["Atenção", "b-warn"], bad: ["Crítico", "b-bad"], off: ["Parada", "b-off"] };
  const badge = s => `<span class="badge ${STATUS[s][1]}">${STATUS[s][0]}</span>`;
  const sum = k => accounts.reduce((a, c) => a + c[k], 0);
  const T = { spent: sum("spent"), buys: sum("buys"), value: sum("value"), impr: sum("impr"), reach: sum("reach"), clicks: sum("clicks") };

  // ---------- Status dos dados (heurística 1: visibilidade) ----------
  const updated = new Date(D.atualizadoEm);
  const ageH = (Date.now() - updated) / 36e5;
  $("#dataStatus").innerHTML = `<span class="dot ${ageH > 24 ? "stale" : ""}" aria-hidden="true"></span>
    Dados de exemplo · ${esc(D.periodo)} · atualizado ${updated.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}${ageH > 24 ? " — <b>desatualizado</b>, peça ao Claude para atualizar" : ""}`;

  // ---------- Tarefas (localStorage) ----------
  const KEY = "otoPainel.tasks.v1";
  let tasks;
  try { tasks = JSON.parse(localStorage.getItem(KEY)) || []; if (!Array.isArray(tasks)) tasks = []; }
  catch { tasks = []; }
  const save = () => { localStorage.setItem(KEY, JSON.stringify(tasks)); updateTaskCount(); };
  const today = () => new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD local
  function updateTaskCount() {
    const n = tasks.filter(t => t.status !== "feito").length;
    $("#navTaskCount").textContent = n || "";
  }

  // ---------- Toast com desfazer (heurística 3: controle e liberdade) ----------
  let toastTimer;
  function toast(msg, undo) {
    const el = $("#toast");
    el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Desfazer</button>' : ""}`;
    el.hidden = false;
    if (undo) el.querySelector("button").onclick = () => { undo(); el.hidden = true; };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 6000);
  }

  // ---------- Telas ----------
  const routes = {
    "/inicio": { title: "Início", render: m => window.renderAssistant(m, api(), modo()) },
    "/perfis": { title: "Quem está usando?", render: renderProfiles },
    "/entrar": { title: "Entrar", render: m => renderEntrar(m, () => { introVista = false; location.hash = otoConta() ? "#/perfis" : "#/criar"; }) },
    "/seguranca": { title: "Conta e segurança", render: m => renderSeguranca(m, irPerfis) },
    "/criar": { title: "Sua conta", render: m => renderCriar(m, () => { introVista = false; irPerfis(); }) },
    "/perfil/novo": { title: "Novo perfil", render: m => renderPerfilForm(m, null, () => { irPerfis(); }) },
    "/atalhos": { title: "Atalhos", render: renderShortcuts },
    "/": { title: "Visão geral", render: renderOverview },
    "/contas": { title: "Contas de anúncio", render: renderAccounts },
    "/relatorio": { title: "Relatório", render: m => renderReport(m) },
    "/tarefas": { title: "Tarefas", render: renderTasks },
  };
  const ui = { sort: "value", dir: -1, q: "", st: "", taskFilter: "abertas", taskQ: "", repAct: "acao", repQ: "" };

  function route() {
    let path = location.hash.slice(1) || "/inicio";
    const livres = ["/perfis", "/criar", "/perfil/novo", "/entrar", "/seguranca"];
    if (path === "/seguranca" && !otoTemLogin) path = "/perfis";
    if (otoPrecisaLogin()) path = "/entrar";
    else if (!otoConta()) path = "/criar";
    else if (!otoConta().perfis.length && path !== "/criar") path = "/perfil/novo";
    else if (!perfil() && !livres.includes(path) && !path.startsWith("/perfil/")) path = "/perfis";
    if (path.startsWith("/") && ["/", "/contas", "/relatorio", "/tarefas"].includes(path) && perfil() && modo() !== "trabalho") path = "/inicio";
    document.body.dataset.perfil = perfil() ? modo() : "";
    const escolhendo = livres.includes(path) || path.startsWith("/perfil/");
    document.body.classList.toggle("immersive", path === "/inicio" || escolhendo);
    document.body.classList.toggle("choosing", escolhendo);
    const accM = path.match(/^\/conta\/(\d+)$/), edM = path.match(/^\/perfil\/editar\/([\w-]+)$/);
    const r = accM ? { title: (accById[accM[1]]?.name || "Conta") + " · Relatório", render: m => renderAccountReport(m, accM[1]) }
      : edM ? { title: "Editar perfil", render: m => renderPerfilForm(m, edM[1], () => { irPerfis(); }) }
      : routes[path] || routes["/"];
    const cur = accM ? "/contas" : routes[path] ? path : "/";
    document.querySelectorAll(".sidebar nav a").forEach(a =>
      a.dataset.route === cur ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    $("#crumbs").textContent = r.title;
    document.title = `${r.title} · Oto Painel`;
    r.render($("#main"));
    closeMenu();
    window.scrollTo(0, 0);
  }

  // ---------- Perfis (estilo "quem está assistindo?") ----------
  const PKEY = "otoPainel.perfil";
  const irPerfis = () => { if (location.hash === "#/perfis") route(); else location.hash = "#/perfis"; };
  const meusPerfis = () => otoConta()?.perfis || [];
  function perfil() { const p = localStorage.getItem(PKEY); return meusPerfis().some(x => x.id === p) ? p : ""; }
  // O painel de anúncios só existe em perfis criados para "Gerenciar anúncios"
  const modo = () => otoPerfil()?.usos.includes("anuncios") ? "trabalho" : "pessoal";
  const CORES = ["#2f7cff", "#14b8a6", "#e11d48"];
  let introVista = false;
  function renderProfiles(main) {
    const intro = !introVista && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    introVista = true;
    const ps = meusPerfis(), cabe = ps.length < otoMaxPerfis;
    main.innerHTML = `${intro ? `<div class="intro" aria-hidden="true"><div class="intro-logo">${"OTO".split("").map((c, i) => `<span style="--i:${i}">${c}</span>`).join("")}</div></div>` : ""}
      <section class="profiles${intro ? " delay" : ""}"><h1>Quem está usando, ${esc(otoConta().nome)}?</h1>
      <div class="pgrid">${ps.map((p, i) => `<button type="button" class="ptile" data-perfil="${esc(p.id)}" style="--c:${CORES[i % 3]};--i:${i}">
        <span class="pav" aria-hidden="true">${avatarSVG(p.av)}<span class="pedit">✎</span></span><b>${esc(p.nome)}</b><small>${esc(p.usos.map(otoUsoNome).join(", "))}</small></button>`).join("")}
        ${cabe ? `<button type="button" class="ptile padd" style="--i:${ps.length}"><span class="pav" aria-hidden="true">+</span><b>Adicionar perfil</b><small>${ps.length}/${otoMaxPerfis}</small></button>` : ""}</div>
      <div class="pacts"><button type="button" class="pmanage" id="gerir" aria-pressed="false">Gerenciar perfis</button><a class="pmanage" href="#/criar">Editar conta</a>${otoTemLogin ? `<a class="pmanage" href="#/seguranca">Segurança</a><button type="button" class="pmanage" id="sair">Sair</button>` : ""}</div></section>
      <div class="pload" hidden aria-live="polite"><div class="ring"></div><span class="sr-only">Entrando…</span></div>`;
    const sec = main.querySelector(".profiles");
    const go = id => {
      if (sec.classList.contains("editing")) { location.hash = "#/perfil/editar/" + id; return; }
      localStorage.setItem(PKEY, id);
      const tile = main.querySelector(`.ptile[data-perfil="${id}"]`);
      sec.classList.add("leaving"); tile.classList.add("picked");
      setTimeout(() => { main.querySelector(".pload").hidden = false; }, 450);
      setTimeout(() => { location.hash = "#/inicio"; route(); }, 1500);
    };
    main.querySelectorAll(".ptile[data-perfil]").forEach(b => b.onclick = () => go(b.dataset.perfil));
    const sair = main.querySelector("#sair"); if (sair) sair.onclick = otoSair;
    const add = main.querySelector(".padd"); if (add) add.onclick = () => { location.hash = "#/perfil/novo"; };
    main.querySelector("#gerir").onclick = e => {
      const on = sec.classList.toggle("editing");
      e.target.setAttribute("aria-pressed", on); e.target.textContent = on ? "Concluído" : "Gerenciar perfis";
      sec.querySelector("h1").textContent = on ? "Gerenciar perfis" : `Quem está usando, ${otoConta().nome}?`;
    };
  }
  const ATALHOS = [["YouTube", "https://www.youtube.com", "Vídeos"], ["Netflix", "https://www.netflix.com", "Filmes e séries"],
    ["Spotify", "https://open.spotify.com", "Música"], ["GitHub", "https://github.com", "Seus repositórios"],
    ["MDN Web Docs", "https://developer.mozilla.org/pt-BR/", "HTML, CSS e JS"], ["Roadmap.sh", "https://roadmap.sh", "Trilhas de estudo"],
    ["LinkedIn Vagas", "https://www.linkedin.com/jobs/", "Estágios e júnior"], ["Webmotors", "https://www.webmotors.com.br", "Carros"],
    ["Tabela FIPE", "https://veiculos.fipe.org.br", "Preço de carros"], ["Status Invest", "https://statusinvest.com.br", "Ações e FIIs"],
    ["Tesouro Direto", "https://www.tesourodireto.com.br", "Renda fixa"], ["Google Agenda", "https://calendar.google.com", "Compromissos"]];
  const AKEY = "otoPainel.atalhos";
  const meus = () => { try { return JSON.parse(localStorage.getItem(AKEY)) || []; } catch { return []; } };
  function renderShortcuts(main) {
    const mine = meus();
    main.innerHTML = `<h1>Atalhos</h1><p class="sub">Abrem numa nova aba. Adicione o que quiser; para o resto, pergunte ao OTO no Início.</p>
      <form class="addlink" id="addLink"><input name="n" required maxlength="40" placeholder="Nome (ex: Faculdade)" aria-label="Nome do atalho">
        <input name="u" required type="url" placeholder="https://..." aria-label="Endereço do atalho"><button class="btn primary">+ Adicionar</button></form>
      <div class="sgrid">${mine.map(([n, u], i) => `<div class="scard mine"><a href="${esc(u)}" target="_blank" rel="noopener"><b>${esc(n)} ↗</b><small>${esc(u.replace(/^https?:\/\//, "").slice(0, 40))}</small></a>
          <button type="button" class="icon-btn" data-del="${i}" aria-label="Remover ${esc(n)}">✕</button></div>`).join("")}
        ${ATALHOS.map(([n, u, d]) => `<a class="scard" href="${esc(u)}" target="_blank" rel="noopener"><b>${esc(n)} ↗</b><small>${esc(d)}</small></a>`).join("")}</div>`;
    main.querySelector("#addLink").onsubmit = e => {
      e.preventDefault(); const f = e.target, u = f.u.value.trim();
      if (!/^https?:\/\//.test(u)) return toast("Use um endereço que comece com https://");
      localStorage.setItem(AKEY, JSON.stringify([[f.n.value.trim(), u], ...mine])); renderShortcuts(main); toast("Atalho adicionado.");
    };
    main.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
      const list = meus(), [rem] = list.splice(+b.dataset.del, 1);
      localStorage.setItem(AKEY, JSON.stringify(list)); renderShortcuts(main);
      toast("Atalho removido.", () => { list.splice(+b.dataset.del, 0, rem); localStorage.setItem(AKEY, JSON.stringify(list)); renderShortcuts(main); });
    });
  }

  function renderOverview(main) {
    const roas = T.spent ? T.value / T.spent : 0;
    const cpa = T.buys ? T.spent / T.buys : 0;
    const active = accounts.filter(a => a.spent);
    const alerts = accounts.filter(a => a.status === "bad" || a.status === "warn").sort((a, b) => (b.cpa ?? 1e9) - (a.cpa ?? 1e9));
    const top = [...active].sort((a, b) => b.value - a.value).slice(0, 6);
    const maxV = top[0]?.value || 1;
    const open = tasks.filter(t => t.status !== "feito");
    const late = open.filter(t => t.due && t.due < today());

    main.innerHTML = `
      <h1>Olá, ${esc(otoConta().nome)} 👋</h1>
      <p class="sub">Resumo de ${active.length} contas ativas · ${esc(D.periodo.toLowerCase())}.</p>
      <section class="kpis" aria-label="Indicadores">
        ${kpi("Investido", brl(T.spent), "", true)}
        ${kpi("Valor em compras", brl(T.value), "", true)}
        ${kpi("ROAS", x(roas), "retorno por R$ 1 investido", true)}
        ${kpi("Custo por compra", brl(cpa), "meta: até R$ 10,00")}
        ${kpi("Compras", int(T.buys))}
        ${kpi("Impressões", int(T.impr))}
        ${kpi("CPM", brl(T.impr ? T.spent / T.impr * 1000 : 0))}
        ${kpi("CTR (link)", pct(T.impr ? T.clicks / T.impr * 100 : 0))}
      </section>
      <div class="cols">
        <section class="card" aria-labelledby="hAlert">
          <h2 id="hAlert">⚠️ Precisa de atenção (${alerts.length})</h2>
          ${alerts.length ? `<ul class="list">${alerts.map(a => `
            <li><a href="#/conta/${a.id}">${esc(a.name)}</a> ${badge(a.status)}
              <span class="meta">${a.buys ? `${brl(a.cpa)}/compra` : "investiu sem vender"} · <a href="#/conta/${a.id}">Ver relatório</a></span></li>`).join("")}</ul>`
            : `<p class="empty">Nenhuma conta com custo por compra acima de R$ 10. 🎉</p>`}
        </section>
        <section class="card" aria-labelledby="hTop">
          <h2 id="hTop">Maior faturamento</h2>
          <ul class="list">${top.map(a => `
            <li><span style="min-width:150px">${esc(a.name)}</span>
              <span class="bar" aria-hidden="true"><i style="width:${(a.value / maxV * 100).toFixed(1)}%"></i></span>
              <span class="meta">${brl(a.value)}</span></li>`).join("")}</ul>
          <h2 style="margin-top:20px">Tarefas</h2>
          <p class="sub" style="margin:0">${open.length} em aberto${late.length ? ` · <span class="late">${late.length} atrasada(s)</span>` : ""} · <a href="#/tarefas">ver tarefas</a></p>
        </section>
      </div>`;
  }
  const kpi = (lbl, val, hint = "", hl = false) =>
    `<div class="card kpi${hl ? " hl" : ""}"><div class="lbl">${lbl}</div><div class="val">${val}</div>${hint ? `<div class="hint">${hint}</div>` : ""}</div>`;

  const COLS = [
    ["name", "Cliente"], ["spent", "Investido"], ["value", "Valor compras"], ["roas", "ROAS"], ["cpa", "Custo/compra"],
    ["buys", "Compras"], ["impr", "Impressões"], ["cpm", "CPM"], ["ctr", "CTR link"], ["cpc", "CPC link"],
  ];
  function renderAccounts(main) {
    main.innerHTML = `
      <h1>Contas de anúncio</h1>
      <p class="sub">${accounts.length + D.semDados.length} contas vinculadas. Clique no nome para ver o relatório detalhado; no título da coluna para ordenar.</p>
      <div class="toolbar">
        <input type="search" id="accQ" placeholder="Buscar cliente…  (atalho /)" aria-label="Buscar cliente" value="${esc(ui.q)}">
        <select id="accSt" aria-label="Filtrar por situação">
          <option value="">Todas as situações</option>
          ${Object.entries(STATUS).map(([k, [l]]) => `<option value="${k}" ${ui.st === k ? "selected" : ""}>${l}</option>`).join("")}
        </select>
        <span class="grow"></span>
        <span class="sub" id="accCount" style="margin:0" aria-live="polite"></span>
      </div>
      <div class="table-wrap"><table>
        <caption class="skip">Desempenho por conta</caption>
        <thead><tr>${COLS.map(([k, l]) => `<th scope="col" ${ui.sort === k ? `aria-sort="${ui.dir < 0 ? "descending" : "ascending"}"` : ""}><button type="button" data-sort="${k}">${l}${ui.sort === k ? (ui.dir < 0 ? " ↓" : " ↑") : ""}</button></th>`).join("")}<th scope="col">Ações</th></tr></thead>
        <tbody id="accBody"></tbody>
        <tfoot id="accFoot"></tfoot>
      </table></div>
      <div class="legend">${Object.values(STATUS).map(([l, c]) => `<span><span class="badge ${c}" style="margin:0 4px 0 0">${l}</span></span>`).join("")}
        <span>Bom ≤ R$ 10/compra · Atenção até R$ 20 · Crítico acima disso</span></div>
      ${D.semDados.length ? `<section class="card" style="margin-top:18px"><h2>Sem leitura pela Meta ainda</h2>
        <p class="sub" style="margin:0 0 8px">A Meta ainda não libera o acesso automático a estas contas. Abra direto no Gerenciador:</p>
        <ul class="list">${D.semDados.map(([n, id]) => `<li>${esc(n)}<span class="meta"><a href="${adsLink(id)}" target="_blank" rel="noopener">Abrir ↗</a></span></li>`).join("")}</ul></section>` : ""}`;

    const draw = () => {
      const q = ui.q.trim().toLowerCase();
      const rows = accounts
        .filter(a => (!q || a.name.toLowerCase().includes(q)) && (!ui.st || a.status === ui.st))
        .sort((a, b) => {
          const va = a[ui.sort], vb = b[ui.sort];
          if (ui.sort === "name") return va.localeCompare(vb, "pt-BR") * ui.dir;
          return ((va ?? Infinity) - (vb ?? Infinity)) * ui.dir || 0;
        });
      $("#accCount").textContent = `${rows.length} de ${accounts.length}`;
      $("#accBody").innerHTML = rows.length ? rows.map(a => `<tr>
          <td><a href="#/conta/${a.id}">${esc(a.name)}</a> ${badge(a.status)}</td>
          <td>${brl(a.spent)}</td><td>${brl(a.value)}</td><td>${x(a.roas)}</td>
          <td>${a.cpa == null ? "—" : brl(a.cpa)}</td><td>${int(a.buys)}</td><td>${int(a.impr)}</td>
          <td>${brl(a.cpm)}</td><td>${pct(a.ctr)}</td><td>${brl(a.cpc)}</td>
          <td><a href="${adsLink(a.id)}" target="_blank" rel="noopener" aria-label="Abrir ${esc(a.name)} no Gerenciador">Gerenciador ↗</a></td></tr>`).join("")
        : `<tr><td colspan="${COLS.length + 1}" class="empty">Nenhuma conta encontrada. <button class="link-btn" id="clearF" type="button">Limpar filtros</button></td></tr>`;
      const s = rows.reduce((t, a) => (t.spent += a.spent, t.value += a.value, t.buys += a.buys, t.impr += a.impr, t.clicks += a.clicks, t), { spent: 0, value: 0, buys: 0, impr: 0, clicks: 0 });
      $("#accFoot").innerHTML = rows.length ? `<tr><td>Total</td><td>${brl(s.spent)}</td><td>${brl(s.value)}</td><td>${x(s.spent ? s.value / s.spent : 0)}</td>
        <td>${s.buys ? brl(s.spent / s.buys) : "—"}</td><td>${int(s.buys)}</td><td>${int(s.impr)}</td><td>${brl(s.impr ? s.spent / s.impr * 1000 : 0)}</td>
        <td>${pct(s.impr ? s.clicks / s.impr * 100 : 0)}</td><td>${brl(s.clicks ? s.spent / s.clicks : 0)}</td><td></td></tr>` : "";
      const c = $("#clearF");
      if (c) c.onclick = () => { ui.q = ""; ui.st = ""; renderAccounts(main); };
    };
    $("#accQ").oninput = e => { ui.q = e.target.value; draw(); };
    $("#accSt").onchange = e => { ui.st = e.target.value; draw(); };
    main.querySelectorAll("[data-sort]").forEach(b => b.onclick = () => {
      const k = b.dataset.sort;
      ui.dir = ui.sort === k ? -ui.dir : (k === "name" || k === "cpa" ? 1 : -1);
      ui.sort = k;
      renderAccounts(main);
      $(`[data-sort="${k}"]`).focus();
    });
    draw();
  }

  function renderTasks(main) {
    const F = { abertas: ["Abertas", t => t.status !== "feito"], hoje: ["Vencem hoje", t => t.status !== "feito" && t.due === today()],
      atrasadas: ["Atrasadas", t => t.status !== "feito" && t.due && t.due < today()], feitas: ["Concluídas", t => t.status === "feito"], todas: ["Todas", () => true] };
    main.innerHTML = `
      <h1>Tarefas</h1>
      <p class="sub">Conferências de anúncio e demandas dos clientes. Ficam salvas neste navegador.</p>
      <div class="toolbar">
        <div class="tabs" role="group" aria-label="Filtrar tarefas">${Object.entries(F).map(([k, [l]]) =>
          `<button type="button" data-f="${k}" aria-pressed="${ui.taskFilter === k}">${l}</button>`).join("")}</div>
        <input type="search" id="taskQ" placeholder="Buscar tarefa…  (atalho /)" aria-label="Buscar tarefa" value="${esc(ui.taskQ)}">
        <span class="grow"></span>
        <button class="btn primary" type="button" id="newTask">+ Nova tarefa <kbd style="margin-left:6px;background:transparent;color:#fff;border-color:rgba(255,255,255,.4)">N</kbd></button>
      </div>
      <div id="taskList"></div>`;
    const draw = () => {
      const q = ui.taskQ.trim().toLowerCase();
      const list = tasks.filter(F[ui.taskFilter][1])
        .filter(t => !q || (t.name + " " + t.client + " " + t.desc).toLowerCase().includes(q))
        .sort((a, b) => (a.status === "feito") - (b.status === "feito") || (a.due || "9999").localeCompare(b.due || "9999") || b.prio - a.prio);
      $("#taskList").innerHTML = list.length ? list.map(t => {
        const late = t.status !== "feito" && t.due && t.due < today();
        return `<article class="task ${t.status === "feito" ? "done" : ""}">
          <input type="checkbox" data-done="${t.id}" ${t.status === "feito" ? "checked" : ""} aria-label="Marcar ${esc(t.name)} como concluída">
          <div class="body">
            <button type="button" class="t-name" data-edit="${t.id}">${esc(t.name)}</button>
            <div class="t-meta">
              ${t.client ? `<span>👤 ${esc(t.client)}</span>` : ""}
              ${t.due ? `<span class="${late ? "late" : ""}">📅 ${t.due.split("-").reverse().join("/")}${late ? " · atrasada" : ""}</span>` : ""}
              <span>${["", "Baixa", "Média", "Alta"][t.prio]} prioridade</span>
              ${t.status === "fazendo" ? `<span class="badge b-ok" style="margin:0">Fazendo</span>` : ""}
            </div>
          </div></article>`;
      }).join("") : `<div class="card empty">${tasks.length ? "Nenhuma tarefa neste filtro." : "Nenhuma tarefa ainda. Crie a primeira com <b>+ Nova tarefa</b>."}</div>`;
    };
    main.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { ui.taskFilter = b.dataset.f; renderTasks(main); $(`[data-f="${b.dataset.f}"]`).focus(); });
    $("#taskQ").oninput = e => { ui.taskQ = e.target.value; draw(); };
    $("#newTask").onclick = () => openTask();
    $("#taskList").onclick = e => {
      const ed = e.target.closest("[data-edit]");
      if (ed) openTask(tasks.find(t => t.id === ed.dataset.edit));
    };
    $("#taskList").onchange = e => {
      const id = e.target.dataset.done; if (!id) return;
      const t = tasks.find(t => t.id === id), prev = t.status;
      t.status = e.target.checked ? "feito" : "pendente";
      save(); draw();
      toast(e.target.checked ? "Tarefa concluída." : "Tarefa reaberta.", () => { t.status = prev; save(); draw(); });
    };
    draw();
  }

  // ---------- Diagnóstico de anúncios ----------
  // Regras: meta da casa é até R$ 10 por compra.
  const R = { meta: 10, pausaSemVenda: 30, pausaCpa: 25, pausaCpaMin: 40, escalaCpa: 6, escalaMin: 10, freqAlta: 3.5, cpcTopo: 1.0, topoShare: 0.35 };
  const isSales = c => /VEND|VND|COMPRA|CONVERS|CARD[ÁA]PIO/i.test(c);
  const ACT = {
    pausar: ["Pausar", "b-bad", 0], trocar: ["Trocar criativo", "b-warn", 1], melhorar: ["Melhorar", "b-warn", 2],
    aguardar: ["Aguardar", "b-off", 4], escalar: ["Escalar", "b-ok", 3], manter: ["Manter", "b-off", 5], revisar: ["Revisar topo", "b-warn", 2],
  };
  const accById = Object.fromEntries(accounts.map(a => [a.id, a]));
  const ads = (window.PAINEL_ADS || []).map(([acc, camp, adset, name, spent, buys, value, impr, clicks, freq, id]) => {
    const sales = isSales(camp), cpa = buys ? spent / buys : null, cpc = clicks ? spent / clicks : null;
    let act = "manter", why = "Dentro da meta.";
    if (!spent) { act = "aguardar"; why = "Ainda não gastou no período (novo ou em análise)."; }
    else if (sales) {
      if (!buys && spent >= R.pausaSemVenda) { act = "pausar"; why = `Gastou ${brl(spent)} sem nenhuma compra.`; }
      else if (!buys) { act = "aguardar"; why = `Gastou só ${brl(spent)}: pouco dado para julgar. Reavaliar ao passar de ${brl(R.pausaSemVenda)}.`; }
      else if (cpa > R.pausaCpa && spent >= R.pausaCpaMin) { act = "pausar"; why = `Custo por compra de ${brl(cpa)}, mais que o dobro da meta de ${brl(R.meta)}.`; }
      else if (freq >= R.freqAlta) { act = "trocar"; why = `Frequência ${freq.toFixed(1)}: o público já viu muitas vezes. Suba um criativo novo neste conjunto.`; }
      else if (cpa > R.meta) { act = "melhorar"; why = `Custo por compra de ${brl(cpa)}, acima da meta de ${brl(R.meta)}. Testar nova copy/oferta ou reduzir verba.`; }
      else if (cpa <= R.escalaCpa && buys >= R.escalaMin) { act = "escalar"; why = `${buys} compras a ${brl(cpa)} cada. Aumentar verba do conjunto em 20% ou duplicar.`; }
    } else {
      if (cpc != null && cpc > R.cpcTopo && spent >= 20) { act = "revisar"; why = `Campanha de topo com CPC de ${brl(cpc)} (acima de ${brl(R.cpcTopo)}). Trocar criativo ou público.`; }
      else { why = "Campanha de topo (tráfego/engajamento): não é julgada por compras."; }
    }
    return { acc, accName: accById[acc]?.name || acc, camp, adset, name, spent, buys, value, impr, clicks, freq, id, sales, cpa, cpc, act, why,
      roas: spent ? value / spent : 0 };
  });
  const CKEY = "otoPainel.conferidos.v1";
  let conferidos;
  try { conferidos = new Set(JSON.parse(localStorage.getItem(CKEY)) || []); } catch { conferidos = new Set(); }
  const markConferido = id => { conferidos.add(id); localStorage.setItem(CKEY, JSON.stringify([...conferidos])); };
  const adLink = a => `https://adsmanager.facebook.com/adsmanager/manage/ads/edit?act=${a.acc}&selected_ad_ids=${a.id}`;
  const actBadge = k => `<span class="badge ${ACT[k][1]}" style="margin:0">${ACT[k][0]}</span>`;

  function accountInsights(acc) {
    const list = ads.filter(a => a.acc === acc.id);
    const spentAll = list.reduce((s, a) => s + a.spent, 0);
    const topo = list.filter(a => !a.sales).reduce((s, a) => s + a.spent, 0);
    const pause = list.filter(a => a.act === "pausar");
    const tips = [];
    if (!list.length) tips.push(["info", "Nenhum anúncio ativo com detalhes lidos. Confira no Gerenciador se a conta está rodando."]);
    if (acc.spent && !acc.buys) tips.push(["bad", "A conta investiu e não registrou compras. Confira o pixel/evento de compra e se existe campanha de vendas ativa."]);
    if (pause.length) tips.push(["bad", `Pausar ${pause.length} anúncio(s): eles gastaram ${brl(pause.reduce((s, a) => s + a.spent, 0))} nos últimos 30 dias com retorno ruim. Essa verba pode ir para os que vendem.`]);
    if (list.length && !list.some(a => a.sales && a.spent)) tips.push(["bad", "Nenhuma campanha de vendas gastando agora: só tráfego/engajamento. Sem campanha de compra a conta não gera pedidos pelo anúncio."]);
    if (spentAll && topo / spentAll > R.topoShare) tips.push(["warn", `${Math.round(topo / spentAll * 100)}% da verba ativa está em topo de funil (tráfego/engajamento). Se o foco é venda, mova parte para a campanha de vendas.`]);
    const sat = list.filter(a => a.act === "trocar");
    if (sat.length) tips.push(["warn", `${sat.length} anúncio(s) com frequência alta: o público está saturado. Produzir criativos novos.`]);
    const best = list.filter(a => a.sales && a.buys >= 5).sort((a, b) => a.cpa - b.cpa)[0];
    if (best) tips.push(best.cpa <= R.meta
      ? ["ok", `Melhor anúncio: "${best.name}" — ${best.buys} compras a ${brl(best.cpa)}. Use como base para os próximos criativos.`]
      : ["warn", `Nem o melhor anúncio bate a meta: "${best.name}" tem ${best.buys} compras a ${brl(best.cpa)}. A conta precisa de criativos e oferta novos.`]);
    const copies = list.filter(a => /C[óo]pia/i.test(a.name)).length;
    if (copies >= 4) tips.push(["info", `${copies} anúncios são "— Cópia". Renomeie no padrão da casa para facilitar a leitura dos relatórios.`]);
    if (acc.cpm > 12) tips.push(["warn", `CPM de ${brl(acc.cpm)}, acima da média das contas (${brl(T.spent / T.impr * 1000)}). Público pequeno ou criativo fraco encarecem a entrega.`]);
    if (acc.status === "ok" && !pause.length) tips.push(["ok", "Conta saudável: dentro da meta de custo por compra."]);
    return { list, tips, pause };
  }

  function renderReport(main) {
    const counts = Object.fromEntries(Object.keys(ACT).map(k => [k, ads.filter(a => a.act === k)]));
    const save = counts.pausar.reduce((s, a) => s + a.spent, 0);
    const f = ui.repAct ?? "acao";
    const filtered = ads.filter(a => f === "acao" ? ["pausar", "trocar", "melhorar", "revisar", "escalar"].includes(a.act) : f === "todos" || a.act === f)
      .filter(a => !ui.repQ || (a.accName + a.name + a.camp).toLowerCase().includes(ui.repQ.toLowerCase()))
      .sort((a, b) => ACT[a.act][2] - ACT[b.act][2] || b.spent - a.spent);
    main.innerHTML = `
      <div class="row-between no-print-wrap"><div><h1>Relatório geral</h1>
        <p class="sub">${ads.length} anúncios ativos analisados em ${new Set(ads.map(a => a.acc)).size} contas · ${esc(D.periodo.toLowerCase())}.</p></div>
        <div class="no-print" style="display:flex;gap:8px"><button class="btn" id="csvBtn" type="button">Baixar CSV</button><button class="btn primary" type="button" onclick="print()">Imprimir / PDF</button></div></div>
      <section class="kpis">
        ${kpi("Para pausar", counts.pausar.length, `gastaram ${brl(save)} em 30 dias`, true)}
        ${kpi("Trocar criativo", counts.trocar.length, "frequência alta")}
        ${kpi("Melhorar", counts.melhorar.length + counts.revisar.length, "acima da meta ou CPC alto")}
        ${kpi("Escalar", counts.escalar.length, `≤ ${brl(R.escalaCpa)} por compra`)}
      </section>
      <section class="card" style="margin-bottom:16px"><h2>Contas que mais precisam de ação</h2><ul class="list">
        ${accounts.map(a => ({ a, n: ads.filter(x => x.acc === a.id && x.act === "pausar").length, w: ads.filter(x => x.acc === a.id && x.act === "pausar").reduce((s, x) => s + x.spent, 0) }))
          .filter(x => x.n).sort((p, q) => q.w - p.w).slice(0, 8)
          .map(x => `<li><a href="#/conta/${x.a.id}">${esc(x.a.name)}</a> ${badge(x.a.status)}<span class="meta">${x.n} p/ pausar · ${brl(x.w)}</span></li>`).join("") || "<li>Nenhuma conta com anúncio para pausar.</li>"}
      </ul></section>
      <div class="toolbar no-print">
        <div class="tabs" role="group" aria-label="Filtrar por ação">
          ${[["acao", "Com ação"], ["pausar", "Pausar"], ["trocar", "Trocar criativo"], ["melhorar", "Melhorar"], ["revisar", "Revisar topo"], ["escalar", "Escalar"], ["todos", "Todos"]]
            .map(([k, l]) => `<button type="button" data-ra="${k}" aria-pressed="${f === k}">${l}</button>`).join("")}
        </div>
        <input type="search" id="repQ" placeholder="Buscar conta ou anúncio…" aria-label="Buscar no relatório" value="${esc(ui.repQ || "")}">
      </div>
      ${f === "pausar" ? `<p class="sub" style="margin:0 0 10px">Fila de conferência: ${counts.pausar.filter(a => conferidos.has(a.id)).length} de ${counts.pausar.length} conferidos. Clique em <b>Conferir ↗</b> para abrir o anúncio no Gerenciador antes de pausar.</p>` : ""}
      ${adsTable(filtered, true)}
      ${legendRules()}`;
    main.querySelectorAll("[data-ra]").forEach(b => b.onclick = () => { ui.repAct = b.dataset.ra; renderReport(main); $(`[data-ra="${b.dataset.ra}"]`).focus(); });
    $("#repQ").onchange = e => { ui.repQ = e.target.value; renderReport(main); $("#repQ").focus(); };
    $("#csvBtn").onclick = () => downloadCsv(filtered, "relatorio-geral");
    bindAdActions(main);
  }

  function adsTable(list, showAcc) {
    if (!list.length) return `<div class="card empty">Nenhum anúncio neste filtro.</div>`;
    return `<div class="table-wrap"><table class="ads">
      <thead><tr>${showAcc ? "<th scope=col>Conta</th>" : ""}<th scope=col>Anúncio</th><th scope=col>Ação</th><th scope=col>Investido</th><th scope=col>Compras</th><th scope=col>Custo/compra</th><th scope=col>ROAS</th><th scope=col>Freq.</th><th scope=col>Por quê</th><th scope=col class="no-print">Ir</th></tr></thead>
      <tbody>${list.map(a => `<tr>
        ${showAcc ? `<td><a href="#/conta/${a.acc}">${esc(a.accName)}</a></td>` : ""}
        <td class="wrap"><b>${esc(a.name)}</b><div class="muted">${esc(a.camp)} › ${esc(a.adset)}</div></td>
        <td>${actBadge(a.act)}</td><td>${brl(a.spent)}</td><td>${a.sales ? int(a.buys) : "—"}</td>
        <td>${a.sales && a.cpa != null ? brl(a.cpa) : "—"}</td><td>${a.sales ? x(a.roas) : "—"}</td><td>${a.freq ? a.freq.toFixed(1) : "—"}</td>
        <td class="wrap why">${esc(a.why)}</td>
        <td class="no-print">${a.act === "pausar"
          ? (conferidos.has(a.id)
            ? `<span class="ok-txt">✓ Conferido</span><br><a href="${adLink(a)}" target="_blank" rel="noopener">Abrir de novo ↗</a>`
            : `<a class="btn primary sm" data-check="${a.id}" href="${adLink(a)}" target="_blank" rel="noopener" aria-label="Conferir ${esc(a.name)} no Gerenciador antes de pausar">Conferir ↗</a>`)
          : `<a href="${adLink(a)}" target="_blank" rel="noopener" aria-label="Abrir ${esc(a.name)} no Gerenciador">Abrir ↗</a>`}
          ${["pausar", "trocar", "melhorar", "revisar", "escalar"].includes(a.act) ? `<br><button class="link-btn" type="button" data-task="${a.id}">+ Tarefa</button>` : ""}</td></tr>`).join("")}
      </tbody></table></div>`;
  }
  const legendRules = () => `<p class="legend">Regras: <b>Pausar</b> = vendas sem compra após ${brl(R.pausaSemVenda)} ou custo/compra acima de ${brl(R.pausaCpa)}.
    <b>Trocar criativo</b> = frequência ≥ ${R.freqAlta}. <b>Melhorar</b> = acima da meta de ${brl(R.meta)}. <b>Escalar</b> = ≤ ${brl(R.escalaCpa)} com ${R.escalaMin}+ compras.
    <b>Revisar topo</b> = tráfego/engajamento com CPC acima de ${brl(R.cpcTopo)}. Nada é pausado sozinho: você decide no Gerenciador.</p>`;

  function bindAdActions(main) {
    main.querySelectorAll("[data-check]").forEach(b => b.addEventListener("click", () => {
      markConferido(b.dataset.check);
      setTimeout(route, 300); // deixa a aba abrir antes de redesenhar
      toast("Marcado como conferido. Se estiver ruim mesmo, pause no Gerenciador.");
    }));
    main.querySelectorAll("[data-task]").forEach(b => b.onclick = () => {
      const a = ads.find(x => x.id === b.dataset.task);
      openTask();
      form.name.value = `${ACT[a.act][0].toUpperCase()} | ${a.name}`;
      form.client.value = a.accName;
      form.prio.value = a.act === "pausar" ? "3" : "2";
      form.desc.value = `Ação sugerida: ${ACT[a.act][0]}\nMotivo: ${a.why}\n👉 Link: ${adLink(a)}\nCaminho: ${a.accName} › ${a.camp} › ${a.adset} › ${a.name}\nNúmeros (30 dias): investido ${brl(a.spent)} · compras ${a.buys} · custo/compra ${a.cpa != null ? brl(a.cpa) : "—"} · frequência ${a.freq.toFixed(1)}`;
    });
  }

  function downloadCsv(list, name) {
    const head = ["Conta", "Campanha", "Conjunto", "Anúncio", "Ação", "Motivo", "Investido", "Compras", "Custo por compra", "Valor em compras", "Frequência", "Link"];
    const cell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const num = n => n == null ? "" : n.toFixed(2).replace(".", ",");
    const rows = list.map(a => [a.accName, a.camp, a.adset, a.name, ACT[a.act][0], a.why, num(a.spent), a.buys, num(a.cpa), num(a.value), num(a.freq), adLink(a)].map(cell).join(";"));
    const blob = new Blob(["﻿" + [head.map(cell).join(";"), ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${name}-${today()}.csv` });
    link.click(); URL.revokeObjectURL(link.href);
    toast("CSV baixado.");
  }

  function renderAccountReport(main, id) {
    const acc = accById[id];
    if (!acc) { main.innerHTML = `<div class="card empty">Conta não encontrada. <a href="#/contas">Voltar para contas</a></div>`; return; }
    const { list, tips } = accountInsights(acc);
    const camps = Object.values(list.reduce((m, a) => {
      const c = m[a.camp] ||= { name: a.camp, sales: a.sales, spent: 0, buys: 0, value: 0, n: 0 };
      c.spent += a.spent; c.buys += a.buys; c.value += a.value; c.n++; return m;
    }, {})).sort((a, b) => b.spent - a.spent);
    const icon = { bad: "⛔", warn: "⚠️", ok: "✅", info: "ℹ️" };
    main.innerHTML = `
      <p class="no-print" style="margin:0 0 8px"><a href="#/contas">← Contas</a> · <a href="#/relatorio">Relatório geral</a></p>
      <div class="row-between"><div><h1>${esc(acc.name)} ${badge(acc.status)}</h1>
        <p class="sub">Relatório da conta · ${esc(D.periodo.toLowerCase())} · ID ${acc.id}</p></div>
        <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="${adsLink(acc.id)}" target="_blank" rel="noopener">Gerenciador ↗</a>
          <button class="btn" id="csvBtn" type="button">Baixar CSV</button><button class="btn primary" type="button" onclick="print()">Imprimir / PDF</button></div></div>
      <section class="kpis">
        ${kpi("Investido", brl(acc.spent), "", true)}${kpi("Valor em compras", brl(acc.value), "", true)}
        ${kpi("ROAS", x(acc.roas), "", true)}${kpi("Custo por compra", acc.cpa == null ? "—" : brl(acc.cpa), `meta: ${brl(R.meta)}`)}
        ${kpi("Compras", int(acc.buys))}${kpi("CPM", brl(acc.cpm))}${kpi("CTR (link)", pct(acc.ctr))}${kpi("Alcance", int(acc.reach))}
      </section>
      <section class="card" style="margin-bottom:16px"><h2>O que fazer nesta conta</h2>
        <ul class="list tips">${tips.map(([t, s]) => `<li><span aria-hidden="true">${icon[t]}</span> ${esc(s)}</li>`).join("")}</ul></section>
      ${camps.length ? `<section style="margin-bottom:16px"><h2 class="h2">Campanhas ativas</h2><div class="table-wrap"><table>
        <thead><tr><th scope=col>Campanha</th><th scope=col>Tipo</th><th scope=col>Anúncios</th><th scope=col>Investido</th><th scope=col>Compras</th><th scope=col>Custo/compra</th><th scope=col>ROAS</th></tr></thead>
        <tbody>${camps.map(c => `<tr><td class="wrap">${esc(c.name)}</td><td>${c.sales ? "Vendas" : "Topo"}</td><td>${c.n}</td><td>${brl(c.spent)}</td>
          <td>${c.sales ? int(c.buys) : "—"}</td><td>${c.sales && c.buys ? brl(c.spent / c.buys) : "—"}</td><td>${c.sales && c.spent ? x(c.value / c.spent) : "—"}</td></tr>`).join("")}</tbody></table></div></section>` : ""}
      <h2 class="h2">Anúncios ativos (${list.length})</h2>
      ${adsTable([...list].sort((a, b) => ACT[a.act][2] - ACT[b.act][2] || b.spent - a.spent), false)}
      <p class="legend">Mostra até 15 anúncios ativos com mais gasto por conta.</p>${legendRules()}`;
    $("#csvBtn").onclick = () => downloadCsv(list, `relatorio-${acc.name.toLowerCase().replace(/\W+/g, "-")}`);
    bindAdActions(main);
  }

  // ---------- Modal de tarefa ----------
  const dlg = $("#taskDialog"), form = $("#taskForm");
  $("#tClient").insertAdjacentHTML("beforeend",
    [...accounts.map(a => a.name), ...D.semDados.map(a => a[0])].sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map(n => `<option>${esc(n)}</option>`).join(""));
  let editing = null;
  function openTask(t) {
    editing = t || null;
    $("#taskDialogTitle").textContent = t ? "Editar tarefa" : "Nova tarefa";
    form.name.value = t?.name || "";
    form.desc.value = t?.desc || "";
    form.client.value = t?.client || "";
    form.due.value = t?.due || today();
    form.prio.value = String(t?.prio || 2);
    form.status.value = t?.status || "pendente";
    $("#tDelete").hidden = !t;
    setErr(false);
    dlg.showModal();
    form.name.focus();
  }
  const setErr = on => { $("#tNameErr").hidden = !on; form.name.setAttribute("aria-invalid", on); };
  form.name.oninput = () => form.name.value.trim() && setErr(false);
  form.onsubmit = e => {
    e.preventDefault();
    const name = form.name.value.trim();
    if (!name) { setErr(true); form.name.focus(); return; }
    const data = { name, desc: form.desc.value, client: form.client.value, due: form.due.value, prio: +form.prio.value, status: form.status.value };
    if (editing) Object.assign(editing, data);
    else tasks.unshift({ id: (crypto.randomUUID?.() || String(Date.now() + Math.random())), created: new Date().toISOString(), ...data });
    save(); dlg.close();
    toast(editing ? "Tarefa atualizada." : "Tarefa criada.");
    if (location.hash !== "#/tarefas") location.hash = "#/tarefas"; else route();
  };
  $("#tDelete").onclick = () => {
    const t = editing, idx = tasks.indexOf(t);
    if (idx < 0) return;
    tasks.splice(idx, 1); save(); dlg.close(); route();
    toast("Tarefa excluída.", () => { tasks.splice(idx, 0, t); save(); route(); });
  };
  $("#tplBtn").onclick = () => {
    if (form.desc.value.trim() && !confirm("Substituir a descrição atual pelo modelo?")) return;
    const c = form.client.value || "<cliente>";
    if (!form.name.value.trim()) form.name.value = "ANÚNCIO | ";
    form.desc.value =
`Anúncio subido pelo Claude em ${new Date().toLocaleDateString("pt-BR")}, pelo MCP da Meta. Conferir no Gerenciador e validar.
👉 Link direto pro anúncio:
Caminho: Conta ${c} › Campanha › Conjunto › Anúncio
Título:
Texto principal:
Descrição: · Botão: · Link:
Validar com a loja:
• Endereço / telefone / região certos
• O link do botão abre o cardápio certo
Conferir também:
• O criativo é o certo e a capa está boa
• "Vários anunciantes" desmarcado
• Página e Instagram da loja certos
• Status ativo e aprovado pela Meta (saiu de "Em análise")
Arquivo:`;
    form.desc.focus();
  };
  // Fecha com aviso se houver texto não salvo (heurística 5: prevenção de erros)
  const dirty = () => editing
    ? form.name.value !== editing.name || form.desc.value !== editing.desc
    : !!(form.name.value.trim() || form.desc.value.trim());
  function tryClose(d) {
    if (d === dlg && dirty() && !confirm("Descartar as alterações desta tarefa?")) return;
    d.close();
  }
  document.querySelectorAll("dialog").forEach(d => {
    d.addEventListener("cancel", e => { e.preventDefault(); tryClose(d); });
    d.querySelectorAll("[data-close]").forEach(b => b.onclick = () => tryClose(d));
    d.addEventListener("click", e => { if (e.target === d) tryClose(d); });
  });
  $("#helpBtn").onclick = () => $("#helpDialog").showModal();

  // ---------- Menu mobile ----------
  const sb = $("#sidebar"), scrim = $("#scrim"), mb = $("#menuBtn");
  function closeMenu() { sb.classList.remove("open"); scrim.hidden = true; mb.setAttribute("aria-expanded", "false"); }
  mb.onclick = () => { const o = !sb.classList.contains("open"); sb.classList.toggle("open", o); scrim.hidden = !o; mb.setAttribute("aria-expanded", o); };
  scrim.onclick = closeMenu;

  // ---------- Atalhos (heurística 7: eficiência) ----------
  document.addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === "n") { e.preventDefault(); openTask(); }
    else if (k === "/") { const s = $("main input[type=search]"); if (s) { e.preventDefault(); s.focus(); } }
    else if (k === "0") location.hash = "#/inicio";
    else if (k === "p") location.hash = "#/perfis";
    else if (k === "1") location.hash = "#/";
    else if (k === "2") location.hash = "#/contas";
    else if (k === "3") location.hash = "#/relatorio";
    else if (k === "4") location.hash = "#/tarefas";
    else if (k === "?") $("#helpDialog").showModal();
  });

  // API para o assistente (assistant.js)
  const api = () => ({ D, T, accounts, ads, ACT, R, tasks, conferidos, brl, int, x, pct, esc, adLink, today, openTask, markConferido, toast });

  window.addEventListener("hashchange", route);
  updateTaskCount();
  // Toda abertura começa na abertura animada + "Quem está usando?", como na Netflix.
  if (location.hash !== "#/perfis") history.replaceState(null, "", otoPrecisaLogin() ? "#/entrar" : otoConta() ? "#/perfis" : "#/criar");
  route();
})();
