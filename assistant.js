// OTO — assistente da aba Início. Comandos de trabalho respondem na hora com os dados do painel; o resto vai para a IA (/api/chat do server.py).
(() => {
  "use strict";
  let raf = 0, clockTimer = 0, recog = null;
  const VKEY = "otoPainel.voz";
  const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  window.renderAssistant = function (main, A, mode = "trabalho") {
    const work = mode === "trabalho";
    cancelAnimationFrame(raf); clearInterval(clockTimer);
    const { T, accounts, ads, brl, int, x, esc, adLink, tasks, conferidos } = A;
    const h = new Date().getHours();
    const saud = h < 5 ? "Boa madrugada" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
    const open = tasks.filter(t => t.status !== "feito");
    const late = open.filter(t => t.due && t.due < A.today());
    const pause = ads.filter(a => a.act === "pausar");
    const crit = accounts.filter(a => a.status === "bad");
    const roas = T.spent ? T.value / T.spent : 0, cpa = T.buys ? T.spent / T.buys : 0;

    main.innerHTML = `
      <section class="jv" aria-label="Assistente OTO">
        <canvas class="jv-bg" aria-hidden="true"></canvas>
        <div class="jv-grid" aria-hidden="true"></div>
        <aside class="jv-hud jv-left" aria-label="Indicadores">
          <div class="hud-title"><span class="dot-live"></span> SISTEMA ONLINE</div>
          <div class="hud-clock" id="jvClock">--:--</div>
          <div class="hud-date" id="jvDate"></div>
          ${work ? `${hud("Investido 30d", brl(T.spent))}
          ${hud("Faturado 30d", brl(T.value))}
          ${hud("ROAS", x(roas), Math.min(roas / 12, 1))}
          ${hud("Custo/compra", brl(cpa), Math.min(10 / Math.max(cpa, .01), 1))}` : hud("Perfil", esc(otoPerfil()?.nome || "Pessoal"))}
        </aside>
        <div class="jv-center">
          <div class="core" id="jvCore" data-state="idle" role="img" aria-label="Ondas de voz do OTO">
            <canvas class="wave" aria-hidden="true"></canvas>
            <div class="core-name">O T O</div>
          </div>
          <div class="jv-status" id="jvStatus" aria-live="polite">Pronto</div>
        </div>
        <aside class="jv-hud jv-right" aria-label="Alertas">
          ${work ? `<div class="hud-title">ALERTAS</div>
          ${alert(pause.length, "anúncios para pausar", "#/relatorio", pause.length ? "bad" : "ok")}
          ${alert(crit.length, "contas críticas", "#/contas", crit.length ? "bad" : "ok")}
          ${alert(ads.filter(a => a.act === "escalar").length, "anúncios para escalar", "#/relatorio", "ok")}
          ${alert(open.length, `tarefas abertas${late.length ? ` · ${late.length} atrasada(s)` : ""}`, "#/tarefas", late.length ? "warn" : "ok")}
          ${alert(pause.filter(a => conferidos.has(a.id)).length + "/" + pause.length, "pausas conferidas", "#/relatorio", "ok")}`
          : `<div class="hud-title">PERGUNTE QUALQUER COISA</div>
          ${otoSugestoes().map(q => `<a href="#" class="hud-link" data-ask="${esc(q)}">${esc(q)}</a>`).join("")}`}
        </aside>
        <div class="jv-chat">
          <div class="jv-log" id="jvLog" role="log" aria-live="polite" aria-label="Conversa com o OTO"></div>
          <div class="jv-chips" id="jvChips"></div>
          <form class="jv-input" id="jvForm" autocomplete="off">
            <button type="button" class="jv-icon" id="jvMic" aria-label="Falar com o OTO" title="Falar (microfone)">🎙</button>
            <input id="jvText" aria-label="Escreva para o OTO" placeholder="${work ? "Fale com o OTO… ex: o que pausar hoje?" : "Pergunte qualquer coisa ao OTO…"}" maxlength="300">
            <button type="button" class="jv-icon" id="jvVoice" aria-pressed="false" title="Voz do OTO ligada/desligada">🔈</button>
            <button type="button" class="jv-icon" id="jvFull" title="Tela cheia (imersivo)" aria-label="Tela cheia">⛶</button>
            <button class="jv-send" type="submit" aria-label="Enviar">➤</button>
          </form>
        </div>
      </section>`;

    const log = main.querySelector("#jvLog"), chipsEl = main.querySelector("#jvChips"), core = main.querySelector("#jvCore"), status = main.querySelector("#jvStatus");
    const input = main.querySelector("#jvText");
    let voice = localStorage.getItem(VKEY) === "1";
    const vBtn = main.querySelector("#jvVoice");
    const syncVoice = () => { vBtn.setAttribute("aria-pressed", voice); vBtn.textContent = voice ? "🔊" : "🔈"; };
    syncVoice();
    vBtn.onclick = () => { voice = !voice; localStorage.setItem(VKEY, voice ? "1" : "0"); syncVoice(); if (!voice) speechSynthesis.cancel(); };

    // Relógio
    const tick = () => {
      const d = new Date();
      const c = main.querySelector("#jvClock"); if (!c) return clearInterval(clockTimer);
      c.textContent = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      main.querySelector("#jvDate").textContent = d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
    };
    tick(); clockTimer = setInterval(tick, 1000);

    // ---- Conversa ----
    main.querySelector(".jv-right").addEventListener("click", e => { const q = e.target.closest("[data-ask]"); if (q) { e.preventDefault(); handle(q.dataset.ask); } });
    const setState = (s, label) => { core.dataset.state = s; status.textContent = label; };
    let busy = Promise.resolve();
    function say(text, html = "", chips = []) {
      busy = busy.then(async () => {
        setState("thinking", "Processando…");
        await sleep(reduce ? 0 : 450);
        setState("speaking", "Falando");
        const m = document.createElement("div");
        m.className = "msg bot";
        m.innerHTML = `<div class="who">OTO</div><p></p>`;
        log.append(m);
        const p = m.querySelector("p");
        if (voice && "speechSynthesis" in window) speak(text.replace(/```[\s\S]*?```/g, " (código na tela) ").slice(0, 400));
        if (reduce) p.textContent = text;
        else for (const t0 = performance.now(); ;) { // por tempo: alcança o texto mesmo se o navegador atrasar os timers
          const n = Math.floor((performance.now() - t0) / 9 * Math.max(1, text.length / 300));
          p.textContent = text.slice(0, n); log.scrollTop = log.scrollHeight;
          if (n >= text.length) break;
          await sleep(16);
        }
        p.textContent = text;
        if (html) m.insertAdjacentHTML("beforeend", html); // html é montado só com valores passados por esc()
        log.scrollTop = log.scrollHeight;
        setChips(chips);
        setState("idle", "Pronto");
      });
      return busy;
    }
    function userSays(text) {
      const m = document.createElement("div");
      m.className = "msg me";
      m.textContent = text;
      log.append(m); log.scrollTop = log.scrollHeight;
    }
    function setChips(list) {
      chipsEl.innerHTML = list.map(c => `<button type="button" class="chip">${esc(c)}</button>`).join("");
      chipsEl.querySelectorAll(".chip").forEach(b => b.onclick = () => handle(b.textContent));
    }
    function speak(t) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(t.replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, ""));
      u.lang = "pt-BR"; u.rate = 1.05; u.pitch = .9;
      const v = speechSynthesis.getVoices().find(v => v.lang === "pt-BR");
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    }

    // ---- Cartões de dados ----
    const card = (title, body) => `<div class="dcard"><div class="dtitle">${title}</div>${body}</div>`;
    const kv = rows => `<div class="kv">${rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("")}</div>`;
    const adRow = a => `<li><div><b>${esc(a.name)}</b><small>${esc(a.accName)} · ${esc(a.why)}</small></div>
      <a class="btn primary sm" href="${adLink(a)}" target="_blank" rel="noopener" data-jvcheck="${a.id}">${a.act === "pausar" ? (conferidos.has(a.id) ? "✓ Abrir" : "Conferir ↗") : "Abrir ↗"}</a></li>`;
    log.addEventListener("click", e => {
      const b = e.target.closest("[data-jvcheck]");
      if (b && ads.find(a => a.id === b.dataset.jvcheck)?.act === "pausar") { A.markConferido(b.dataset.jvcheck); b.textContent = "✓ Abrir"; }
    });

    const C = {
      resumo() {
        return say(`Nos últimos 30 dias você investiu ${brl(T.spent)} e as lojas faturaram ${brl(T.value)} pelos anúncios. ROAS de ${x(roas)} e ${brl(cpa)} por compra. ${cpa <= 10 ? "Está dentro da meta." : "Está acima da meta de 10 reais."}`,
          card("Resumo geral", kv([["Investido", brl(T.spent)], ["Faturado", brl(T.value)], ["ROAS", x(roas)], ["Custo/compra", brl(cpa)], ["Compras", int(T.buys)], ["Contas ativas", accounts.filter(a => a.spent).length]])),
          ["O que pausar?", "Quem está vendendo bem?", "Contas críticas"]);
      },
      pausar() {
        if (!pause.length) return say("Nenhum anúncio para pausar agora. Tudo dentro das regras.", "", ["Mostra o resumo"]);
        const left = pause.filter(a => !conferidos.has(a.id)).length;
        return say(`Separei ${pause.length} anúncios para pausar. ${left ? `Faltam ${left} para você conferir.` : "Você já conferiu todos."} Abra cada um, confira e pause no Gerenciador se concordar.`,
          card("Conferir antes de pausar", `<ul class="alist">${pause.map(adRow).join("")}</ul>`), ["Quem está vendendo bem?", "Criativos saturados", "Abrir relatório"]);
      },
      escalar() {
        const top = ads.filter(a => a.act === "escalar").sort((a, b) => a.cpa - b.cpa).slice(0, 6);
        return say(`Esses são os campeões: custo por compra baixo e volume. Vale subir a verba em uns 20%.`,
          card("Para escalar", `<ul class="alist">${top.map(adRow).join("")}</ul>`), ["O que pausar?", "Mostra o resumo"]);
      },
      trocar() {
        const l = ads.filter(a => a.act === "trocar").sort((a, b) => b.freq - a.freq).slice(0, 8);
        return say(`${l.length} anúncios estão com o público saturado. Bom momento para pedir criativos novos.`,
          card("Criativos saturados", `<ul class="alist">${l.map(adRow).join("")}</ul>`), ["Minhas tarefas", "O que pausar?"]);
      },
      criticas() {
        return say(`${crit.length} contas estão críticas, com custo por compra acima de 20 reais ou sem venda.`,
          card("Contas críticas", `<ul class="alist">${crit.map(a => `<li><div><b>${esc(a.name)}</b><small>${a.buys ? brl(a.cpa) + " por compra" : "sem compras"} · investiu ${brl(a.spent)}</small></div><a class="btn sm" href="#/conta/${a.id}">Relatório</a></li>`).join("")}</ul>`),
          ["O que pausar?", "Mostra o resumo"]);
      },
      tarefas() {
        if (!open.length) return say("Sem tarefas abertas. Quer criar uma?", "", ["Nova tarefa", "Mostra o resumo"]);
        return say(`Você tem ${open.length} tarefa(s) aberta(s)${late.length ? `, ${late.length} atrasada(s)` : ""}.`,
          card("Tarefas abertas", `<ul class="alist">${open.slice(0, 6).map(t => `<li><div><b>${esc(t.name)}</b><small>${esc(t.client || "sem cliente")}${t.due ? " · " + t.due.split("-").reverse().join("/") : ""}</small></div></li>`).join("")}</ul><a class="btn sm" href="#/tarefas">Ver todas</a>`),
          ["Nova tarefa", "O que pausar?"]);
      },
      conta(a) {
        const n = ads.filter(x => x.acc === a.id);
        return say(`${a.name}: investiu ${brl(a.spent)}, ${int(a.buys)} compras, ${a.cpa ? brl(a.cpa) + " por compra" : "sem compras"}, ROAS ${x(a.roas)}. ${n.filter(x => x.act === "pausar").length} anúncio(s) para pausar.`,
          card(esc(a.name), kv([["Investido", brl(a.spent)], ["Faturado", brl(a.value)], ["ROAS", x(a.roas)], ["Custo/compra", a.cpa ? brl(a.cpa) : "—"]]) + `<a class="btn primary sm" href="#/conta/${a.id}">Abrir relatório completo</a>`),
          ["O que pausar?", "Mostra o resumo"]);
      },
      ajuda() {
        return say("Posso te mostrar o resumo das contas, o que pausar, quem escalar, criativos saturados, contas críticas, suas tarefas ou o relatório de uma loja. É só pedir pelo nome, tipo \"como está a Loja Centro?\".", "",
          ["Mostra o resumo", "O que pausar?", "Minhas tarefas"]);
      },
    };

    // ---- IA: tudo que não é comando do painel ----
    const hist = [];
    const N = otoConta()?.nome || "você";
    const sistema = () => `Você é o OTO, assistente pessoal: leal, prestativo, fala português do Brasil.
${otoPerfilIA()} Você pesquisa e responde sobre QUALQUER assunto (ciência, história, notícias, lugares, produtos, código, saúde, dinheiro, curiosidades), mesmo fora do propósito do perfil; o propósito só orienta sugestões e exemplos.
Perfil aberto agora: ${mode}. ${work ? `Dados do painel (30 dias): investido ${brl(T.spent)}, faturado ${brl(T.value)}, ROAS ${x(roas)}, custo/compra ${brl(cpa)}, ${pause.length} anúncios para pausar, ${crit.length} contas críticas, ${open.length} tarefas abertas.` : ""}
Ajude com qualquer assunto: código (dê exemplos curtos em blocos de código), estudos, carros, investimentos (informação geral, sem prometer retorno; você não é consultor financeiro), filmes, curiosidades. Se não souber algo atual (preço de hoje, notícia), diga isso e sugira onde conferir. Responda em no máximo 6 linhas, salvo se ele pedir mais ou for código. Hoje é ${new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}.`;
    async function ai(text) {
      hist.push({ role: "user", content: text });
      await busy;
      setState("thinking", "Pensando…");
      let reply;
      try {
        const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json", ...(localStorage.getItem("otoPainel.token") ? { Authorization: "Bearer " + localStorage.getItem("otoPainel.token") } : {}) },
          body: JSON.stringify({ messages: [{ role: "system", content: sistema() }, ...hist.slice(-12)] }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.reply) throw new Error(j.erro || j.error || "sem resposta");
        reply = j.reply;
        hist.push({ role: "assistant", content: reply });
      } catch (e) {
        hist.pop();
        setState("idle", "Pronto");
        return say(location.port === "7778" || otoTemLogin
          ? `Não consegui responder agora: ${String(e.message).slice(0, 160)}`
          : "Aqui eu só respondo aos comandos do painel. Pra conversar sobre qualquer assunto, use o OTO no link da Netlify.");
      }
      return say(reply);
    }

    function handle(raw) {
      const text = raw.trim(); if (!text) return;
      userSays(text);
      const t = norm(text);
      // perguntas sobre o próprio OTO vêm antes do humor da pessoa
      if (/\b(voce|vc|tu|ce)\b.{0,12}\b(bem|bom|ok|tranquil|de boa)\b|tudo (bem|certo|bom|tranquilo|beleza|joia)( com (voce|vc)| ai)?\W*$|como (voce|vc|ce) (esta|ta|vai)|e (voce|vc)\??$/.test(t))
        return say([`Tô ótimo, ${N}! Sistemas 100%, café virtual tomado. E você, como tá de verdade?`, "Tudo certo por aqui, todos os circuitos funcionando. Valeu por perguntar! E aí, como foi teu dia?"][Math.random() * 2 | 0], "", ["Tô bem", "Cansado", "Estressado"]);
      if (work) {
        const acc = accounts.find(a => norm(a.name).split(/\s+/).filter(w => w.length > 3 && !/burg|pizz|hamb|lanch|resta/.test(w)).some(w => t.includes(w)))
          || accounts.find(a => t.includes(norm(a.name)));
        if (/\b(paus|cortar|desligar)/.test(t) && /anunc|campanh|o que|quais|\bad/.test(t + " o que")) return C.pausar();
        if (/escal|vendendo bem|campe/.test(t)) return C.escalar();
        if (/criativ|saturad|frequen/.test(t)) return C.trocar();
        if (/conta.{0,10}(critic|ruim|pior)|critic/.test(t)) return C.criticas();
        if (/nova tarefa|criar tarefa/.test(t)) { A.openTask(); return say("Abri uma nova tarefa pra você.", "", ["Minhas tarefas"]); }
        if (/minhas tarefas|tarefas|pendenc/.test(t)) return C.tarefas();
        if (/abrir relatorio/.test(t)) { location.hash = "#/relatorio"; return; }
        if (acc) return C.conta(acc);
        if (/resumo|desempenho|como (estao|tao) (as )?contas|roas|faturamento/.test(t)) return C.resumo();
      }
      if (t.length < 40 && /^(to|estou|tou|me sinto|ando|tô)?\s*(bem|otimo|tranquil|de boa|feliz|animad|suave)/.test(t)) return say(`Que bom ouvir isso, ${N}! Bora aproveitar a energia.${work && pause.length ? ` Tem ${pause.length} anúncios pedindo sua conferência.` : ""} No que eu te ajudo?`, "", work ? ["Mostra o resumo", "O que pausar?"] : []);
      if (t.length < 40 && /cansad|exaust|sono|esgotad/.test(t)) return say(work ? `Entendo. Vou ser direto pra te poupar: hoje o que mais importa é ${pause.length ? `conferir ${pause.length} anúncios para pausar` : "manter o que está rodando"}${late.length ? ` e ${late.length} tarefa(s) atrasada(s)` : ""}. O resto pode esperar. E bebe uma água.` : "Então pega leve hoje. Bebe uma água, levanta um pouco, e se quiser eu te distraio com algo leve.", "", work ? ["O que pausar?", "Minhas tarefas"] : ["Me conta uma curiosidade"]);
      if (t.length < 40 && /estress|ansios|\bmal\b|triste|correria|pressao/.test(t)) return say("Respira um pouco. Uma coisa de cada vez: eu organizo e você só decide. Quer desabafar ou quer que eu ajude a destravar algo?");
      if (/^(obrigad|valeu|vlw|tmj)/.test(t)) return say(`Tamo junto, ${N}. Tô aqui se precisar.`);
      if (/^(oi|ola|e ai|eai|fala|bom dia|boa tarde|boa noite)\W*$/.test(t)) return say(`${saud}, ${N}! Como você está?`, "", ["Tô bem", "Cansado", "E você, tá bem?"]);
      if (/^(que horas|que dia|hora|data)\W*/.test(t) && t.length < 25) return say(`Agora são ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} de ${new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}.`);
      return ai(text);
    }

    main.querySelector("#jvForm").onsubmit = e => { e.preventDefault(); const v = input.value; input.value = ""; handle(v); };

    main.querySelector("#jvFull").onclick = () => document.fullscreenElement ? document.exitFullscreen() : main.querySelector(".jv").requestFullscreen?.();

    // Microfone (se o navegador suportar)
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const mic = main.querySelector("#jvMic");
    if (!SR) mic.hidden = true;
    else mic.onclick = () => {
      if (recog) { recog.stop(); return; }
      recog = new SR(); recog.lang = "pt-BR"; recog.interimResults = false;
      mic.classList.add("on"); setState("listening", "Ouvindo…");
      recog.onresult = e => handle(e.results[0][0].transcript);
      recog.onerror = () => A.toast("Não consegui ouvir. Verifique a permissão do microfone.");
      recog.onend = () => { recog = null; mic.classList.remove("on"); if (core.dataset.state === "listening") setState("idle", "Pronto"); };
      recog.start();
    };

    // Abertura
    setState("idle", "Pronto");
    say(work ? `${saud}, ${N}. Sistemas online. Como você está hoje?` : mode === "pessoal" ? `${saud}, ${N}. Tô pronto pra te ajudar com ${otoSugestoes().length ? "o que você escolheu" : "o que precisar"}. Como você está?` : `${saud}, ${N}! Modo diversão ligado. Bora relaxar um pouco? Como você está?`,
      "", work ? ["Tô bem", "Cansado", "Estressado", "Mostra o resumo"] : ["Tô bem", "Cansado", "E você, tá bem?"]);
    if (work) say(`Enquanto isso: ${pause.length} anúncios aguardam sua conferência e ${crit.length} contas estão críticas.`, "", ["Tô bem", "Cansado", "Estressado", "O que pausar?"]);

    // Fundo de partículas
    const cv = main.querySelector(".jv-bg"), ctx = cv.getContext("2d");
    const pts = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - .5) * .0006, vy: (Math.random() - .5) * .0006 }));
    function frame() {
      if (!cv.isConnected) return;
      const w = cv.width = cv.clientWidth * devicePixelRatio, hh = cv.height = cv.clientHeight * devicePixelRatio;
      ctx.clearRect(0, 0, w, hh);
      for (const p of pts) {
        p.x = (p.x + p.vx + 1) % 1; p.y = (p.y + p.vy + 1) % 1;
        ctx.fillStyle = "rgba(94,160,255,.7)"; ctx.beginPath(); ctx.arc(p.x * w, p.y * hh, 1.4 * devicePixelRatio, 0, 7); ctx.fill();
      }
      ctx.strokeStyle = "rgba(47,124,255,.12)"; ctx.lineWidth = devicePixelRatio;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const dx = (pts[i].x - pts[j].x) * w, dy = (pts[i].y - pts[j].y) * hh;
        if (dx * dx + dy * dy < (120 * devicePixelRatio) ** 2) { ctx.beginPath(); ctx.moveTo(pts[i].x * w, pts[i].y * hh); ctx.lineTo(pts[j].x * w, pts[j].y * hh); ctx.stroke(); }
      }
      drawWave();
      if (!reduce) raf = requestAnimationFrame(frame);
    }
    // ---- Ondas de voz ----
    const wc = main.querySelector(".wave"), wx = wc.getContext("2d");
    const LEVEL = { idle: .22, thinking: .45, speaking: 1, listening: .7 };
    const LAYERS = [ // [frequência, velocidade, fase, cor, espessura]
      [1.6, 1.3, 0, "94,160,255", 2.4], [2.3, -1.7, 1.2, "47,124,255", 1.6], [3.1, 2.2, 2.4, "188,214,255", 1.2],
      [1.1, -.9, 3.3, "30,90,220", 3.2], [4.2, 2.8, .7, "255,255,255", .8],
    ];
    let amp = .2, t0 = performance.now();
    function drawWave() {
      const w = wc.width = wc.clientWidth * devicePixelRatio, hh = wc.height = wc.clientHeight * devicePixelRatio;
      const st = core.dataset.state, t = (performance.now() - t0) / 1000;
      // fala tem "sílabas": a amplitude pulsa de forma irregular
      const target = LEVEL[st] * (st === "speaking" ? .55 + .45 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1)) : 1);
      amp += (target - amp) * .08;
      wx.clearRect(0, 0, w, hh);
      wx.globalCompositeOperation = "lighter";
      const mid = hh / 2;
      for (const [f, sp, ph, col, lw] of LAYERS) {
        const g = wx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(.5, `rgba(${col},.95)`); g.addColorStop(1, `rgba(${col},0)`);
        wx.strokeStyle = g; wx.lineWidth = lw * devicePixelRatio;
        wx.shadowColor = `rgba(${col},.9)`; wx.shadowBlur = 18 * devicePixelRatio;
        wx.beginPath();
        for (let i = 0; i <= 160; i++) {
          const u = i / 160, env = Math.sin(Math.PI * u) ** 2; // achata nas pontas
          const y = mid + Math.sin(u * Math.PI * 2 * f + t * sp + ph) * env * amp * hh * .42
                        + Math.sin(u * Math.PI * 9 + t * 4 + ph) * env * amp * hh * .05;
          i ? wx.lineTo(u * w, y) : wx.moveTo(u * w, y);
        }
        wx.stroke();
      }
      // barras de espectro sutis atrás das ondas
      wx.shadowBlur = 0;
      const n = 64;
      for (let i = 0; i < n; i++) {
        const u = (i + .5) / n, env = Math.sin(Math.PI * u);
        const bh = (Math.abs(Math.sin(i * 1.7 + t * 5)) * .6 + .2) * env * amp * hh * .7;
        wx.fillStyle = "rgba(47,124,255,.10)";
        wx.fillRect(u * w - w / n * .3, mid - bh / 2, w / n * .6, bh);
      }
      wx.globalCompositeOperation = "source-over";
    }
    frame();
    input.focus({ preventScroll: true });

    function hud(label, val, bar) {
      return `<div class="hud-item"><span>${label}</span><b>${val}</b>${bar != null ? `<i class="hud-bar"><i style="width:${Math.round(bar * 100)}%"></i></i>` : ""}</div>`;
    }
    function alert(n, label, href, kind) {
      return `<a class="hud-alert ${kind}" href="${href}"><b>${n}</b><span>${label}</span></a>`;
    }
  };
})();
