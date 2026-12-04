// API de login do OTO (Netlify Functions + Netlify Blobs).
// POST /api/cadastrar {email, senha} | POST /api/entrar {email, senha} -> {token, conta}
// GET /api/conta | PUT /api/conta {conta}  (header Authorization: Bearer <token>)
import { getStore } from "@netlify/blobs";
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const SEGREDO = process.env.OTO_SECRET;
const DIAS = 30;
const json = (dados, status = 200) => new Response(JSON.stringify(dados), { status, headers: { "Content-Type": "application/json" } });
const chave = email => createHash("sha256").update(email).digest("hex");
const b64 = s => Buffer.from(s).toString("base64url");
const assina = dados => createHmac("sha256", SEGREDO).update(dados).digest("base64url");

function novoToken(email) {
  const corpo = b64(JSON.stringify({ e: email, exp: Date.now() + DIAS * 864e5 }));
  return `${corpo}.${assina(corpo)}`;
}
function lerToken(req) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  const [corpo, sig] = t.split(".");
  if (!corpo || !sig) return null;
  const esperado = Buffer.from(assina(corpo)), veio = Buffer.from(sig);
  if (esperado.length !== veio.length || !timingSafeEqual(esperado, veio)) return null;
  try { const p = JSON.parse(Buffer.from(corpo, "base64url").toString()); return p.exp > Date.now() ? p.e : null; } catch { return null; }
}
const hashSenha = (senha, sal) => scryptSync(senha, sal, 64).toString("hex");

export default async (req) => {
  if (!SEGREDO) return json({ erro: "Servidor sem OTO_SECRET configurado." }, 500);
  const rota = new URL(req.url).pathname.replace(/^\/api\//, "");
  const db = getStore({ name: "oto-usuarios", consistency: "strong" });
  let corpo = {};
  if (req.method !== "GET") { try { corpo = await req.json(); } catch { return json({ erro: "JSON inválido." }, 400); } }

  if (req.method === "POST" && (rota === "cadastrar" || rota === "entrar")) {
    const email = String(corpo.email || "").trim().toLowerCase(), senha = String(corpo.senha || "");
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) return json({ erro: "E-mail inválido." }, 400);
    if (senha.length < 8 || senha.length > 200) return json({ erro: "A senha precisa ter pelo menos 8 caracteres." }, 400);
    const k = chave(email), user = await db.get(k, { type: "json" });
    if (rota === "cadastrar") {
      if (user) return json({ erro: "Esse e-mail já tem conta. Entre com ele." }, 409);
      const sal = randomBytes(16).toString("hex");
      await db.setJSON(k, { email, sal, hash: hashSenha(senha, sal), conta: null, criadoEm: new Date().toISOString() });
      return json({ token: novoToken(email), conta: null });
    }
    const ok = user && timingSafeEqual(Buffer.from(hashSenha(senha, user.sal), "hex"), Buffer.from(user.hash, "hex"));
    if (!ok) return json({ erro: "E-mail ou senha incorretos." }, 401);
    return json({ token: novoToken(email), conta: user.conta });
  }

  if (rota === "conta") {
    const email = lerToken(req);
    if (!email) return json({ erro: "Sessão expirada. Entre de novo." }, 401);
    const k = chave(email), user = await db.get(k, { type: "json" });
    if (!user) return json({ erro: "Conta não encontrada." }, 404);
    if (req.method === "GET") return json({ conta: user.conta });
    if (req.method === "PUT") {
      const c = corpo.conta;
      if (!c || typeof c !== "object" || JSON.stringify(c).length > 20000) return json({ erro: "Conta inválida." }, 400);
      await db.setJSON(k, { ...user, conta: c });
      return json({ ok: true });
    }
  }
  return json({ erro: "Rota não encontrada." }, 404);
};

export const config = { path: "/api/*" };
