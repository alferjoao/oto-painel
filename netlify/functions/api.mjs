// API de login do OTO (Netlify Functions + Netlify Blobs).
// Públicas:  POST /api/cadastrar {email, senha}            -> {token, conta, codigo}
//            POST /api/entrar {email, senha}               -> {token, conta}
//            POST /api/recuperar {email, codigo, nova}     -> {token, conta, codigo}
// Com login (Authorization: Bearer <token>):
//            GET/PUT /api/conta | POST /api/senha {atual, nova} | POST /api/codigo {senha}
//            POST /api/sair-todos | POST /api/excluir {senha} | POST /api/chat {messages} -> {reply}
import { getStore } from "@netlify/blobs";
import { createHash, createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

const SEGREDO = process.env.OTO_SECRET;
const DIAS = 30, MAX_FALHAS = 5, BLOQUEIO_MIN = 15, LIMITE_CHAT = 100;
const json = (dados, status = 200) => new Response(JSON.stringify(dados), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const chave = email => createHash("sha256").update(email).digest("hex");
const assina = dados => createHmac("sha256", SEGREDO).update(dados).digest("base64url");
const hashDe = (texto, sal) => scryptSync(texto, sal, 64).toString("hex");
const confere = (texto, sal, hash) => !!(sal && hash) && timingSafeEqual(Buffer.from(hashDe(texto, sal), "hex"), Buffer.from(hash, "hex"));
const sal = () => randomBytes(16).toString("hex");

// Código de recuperação: 16 letras/números sem caracteres parecidos (0/O, 1/I)
const ALFA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const novoCodigo = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => ALFA[randomInt(ALFA.length)]).join("")).join("-");
const limpaCodigo = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function comCodigo(user) { const codigo = novoCodigo(), s = sal(); return { codigo, user: { ...user, recSal: s, recHash: hashDe(limpaCodigo(codigo), s) } }; }

// Token assinado; "v" invalida sessões antigas quando a senha muda ou a pessoa sai de todos os aparelhos
function novoToken(user) {
  const corpo = Buffer.from(JSON.stringify({ e: user.email, v: user.v || 0, exp: Date.now() + DIAS * 864e5 })).toString("base64url");
  return `${corpo}.${assina(corpo)}`;
}
function lerToken(req) {
  const [corpo, sig] = (req.headers.get("authorization") || "").replace(/^Bearer /, "").split(".");
  if (!corpo || !sig) return null;
  const a = Buffer.from(assina(corpo)), b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { const p = JSON.parse(Buffer.from(corpo, "base64url").toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
}

const validaEmail = e => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);
const validaSenha = s => typeof s === "string" && s.length >= 8 && s.length <= 200;

export default async (req) => {
  if (!SEGREDO) return json({ erro: "Servidor sem OTO_SECRET configurado." }, 500);
  const rota = new URL(req.url).pathname.replace(/^\/api\//, "");
  const db = getStore({ name: "oto-usuarios", consistency: "strong" });
  const tent = getStore({ name: "oto-tentativas", consistency: "strong" });
  let corpo = {};
  if (req.method !== "GET") { try { corpo = await req.json(); } catch { return json({ erro: "JSON inválido." }, 400); } }

  // Limite de tentativas por e-mail: 5 erros -> bloqueio de 15 minutos
  const bloqueado = async k => { const t = await tent.get(k, { type: "json" }); return t && t.ate > Date.now() ? Math.ceil((t.ate - Date.now()) / 60000) : 0; };
  const falhou = async k => {
    const t = (await tent.get(k, { type: "json" })) || { n: 0 };
    const n = (t.ate && t.ate < Date.now()) ? 1 : t.n + 1;
    await tent.setJSON(k, { n, ate: n >= MAX_FALHAS ? Date.now() + BLOQUEIO_MIN * 6e4 : 0 });
  };
  const limpa = k => tent.delete(k);

  if (req.method === "POST" && ["cadastrar", "entrar", "recuperar"].includes(rota)) {
    const email = String(corpo.email || "").trim().toLowerCase();
    if (!validaEmail(email)) return json({ erro: "E-mail inválido." }, 400);
    const k = chave(email);
    const min = await bloqueado(k);
    if (min) return json({ erro: `Muitas tentativas. Tente de novo em ${min} min.` }, 429);
    const user = await db.get(k, { type: "json" });

    if (rota === "cadastrar") {
      if (!validaSenha(corpo.senha)) return json({ erro: "A senha precisa ter pelo menos 8 caracteres." }, 400);
      if (user) return json({ erro: "Esse e-mail já tem acesso. Entre com ele." }, 409);
      const s = sal();
      const { codigo, user: novo } = comCodigo({ email, sal: s, hash: hashDe(corpo.senha, s), v: 0, conta: null, criadoEm: new Date().toISOString() });
      await db.setJSON(k, novo);
      return json({ token: novoToken(novo), conta: null, codigo });
    }
    if (rota === "entrar") {
      if (!user || !confere(String(corpo.senha || ""), user.sal, user.hash)) { await falhou(k); return json({ erro: "E-mail ou senha incorretos." }, 401); }
      await limpa(k);
      return json({ token: novoToken(user), conta: user.conta, temCodigo: !!user.recHash });
    }
    // recuperar
    if (!validaSenha(corpo.nova)) return json({ erro: "A nova senha precisa ter pelo menos 8 caracteres." }, 400);
    if (!user || !confere(limpaCodigo(corpo.codigo), user.recSal, user.recHash)) { await falhou(k); return json({ erro: "E-mail ou código de recuperação incorretos." }, 401); }
    await limpa(k);
    const s = sal();
    const { codigo, user: atual } = comCodigo({ ...user, sal: s, hash: hashDe(corpo.nova, s), v: (user.v || 0) + 1 });
    await db.setJSON(k, atual);
    return json({ token: novoToken(atual), conta: atual.conta, codigo });
  }

  // Daqui pra baixo precisa de login
  const tk = lerToken(req);
  if (!tk) return json({ erro: "Sessão expirada. Entre de novo." }, 401);
  const k = chave(tk.e), user = await db.get(k, { type: "json" });
  if (!user || (user.v || 0) !== (tk.v || 0)) return json({ erro: "Sessão expirada. Entre de novo." }, 401);
  const precisaSenha = async () => {
    const min = await bloqueado(k);
    if (min) return json({ erro: `Muitas tentativas. Tente de novo em ${min} min.` }, 429);
    if (!confere(String(corpo.senha ?? corpo.atual ?? ""), user.sal, user.hash)) { await falhou(k); return json({ erro: "Senha atual incorreta." }, 401); }
    await limpa(k); return null;
  };

  if (rota === "conta" && req.method === "GET") return json({ conta: user.conta, temCodigo: !!user.recHash });
  if (rota === "conta" && req.method === "PUT") {
    const c = corpo.conta;
    if (!c || typeof c !== "object" || Array.isArray(c) || JSON.stringify(c).length > 20000) return json({ erro: "Conta inválida." }, 400);
    await db.setJSON(k, { ...user, conta: c });
    return json({ ok: true });
  }
  if (req.method !== "POST") return json({ erro: "Rota não encontrada." }, 404);
  if (rota === "senha") {
    if (!validaSenha(corpo.nova)) return json({ erro: "A nova senha precisa ter pelo menos 8 caracteres." }, 400);
    const r = await precisaSenha(); if (r) return r;
    const s = sal(), atual = { ...user, sal: s, hash: hashDe(corpo.nova, s), v: (user.v || 0) + 1 };
    await db.setJSON(k, atual);
    return json({ token: novoToken(atual) });
  }
  if (rota === "codigo") {
    const r = await precisaSenha(); if (r) return r;
    const { codigo, user: atual } = comCodigo(user);
    await db.setJSON(k, atual);
    return json({ codigo });
  }
  if (rota === "sair-todos") {
    const atual = { ...user, v: (user.v || 0) + 1 };
    await db.setJSON(k, atual);
    return json({ token: novoToken(atual) });
  }
  if (rota === "chat") {
    // IA compatível com a API da OpenAI (padrão: Groq, gratuita). Chave só nas variáveis da Netlify.
    if (!process.env.AI_KEY) return json({ erro: "a IA ainda não foi ligada no servidor (falta a chave AI_KEY)." }, 503);
    const hoje = new Date().toISOString().slice(0, 10), uk = `chat:${k}:${hoje}`;
    const usadas = (await tent.get(uk, { type: "json" }))?.n || 0;
    if (usadas >= LIMITE_CHAT) return json({ erro: `você chegou ao limite de ${LIMITE_CHAT} mensagens de hoje. Volta amanhã!` }, 429);
    const msgs = Array.isArray(corpo.messages) ? corpo.messages : [];
    const ok = msgs.length && msgs.every(m => m && ["system", "user", "assistant"].includes(m.role) && typeof m.content === "string" && m.content.length <= 8000);
    if (!ok) return json({ erro: "Mensagens inválidas." }, 400);
    const enviar = [msgs.find(m => m.role === "system"), ...msgs.filter(m => m.role !== "system").slice(-20)].filter(Boolean);
    await tent.setJSON(uk, { n: usadas + 1 });
    try {
      const r = await fetch((process.env.AI_BASE_URL || "https://api.groq.com/openai/v1") + "/chat/completions", {
        method: "POST", signal: AbortSignal.timeout(25000),
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.AI_KEY },
        body: JSON.stringify({ model: process.env.AI_MODEL || "groq/compound-mini", messages: enviar, max_tokens: 900 }) });
      const j = await r.json().catch(() => ({}));
      const reply = j.choices?.[0]?.message?.content;
      if (!r.ok || !reply) return json({ erro: "a IA não respondeu agora. Tenta de novo em alguns segundos." }, 502);
      return json({ reply });
    } catch { return json({ erro: "a IA demorou demais. Tenta de novo." }, 504); }
  }
  if (rota === "excluir") {
    const r = await precisaSenha(); if (r) return r;
    await db.delete(k);
    return json({ ok: true });
  }
  return json({ erro: "Rota não encontrada." }, 404);
};

export const config = { path: "/api/*" };
