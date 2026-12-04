"""OTO Painel: serve o painel e responde /api/chat com o Claude (Anthropic).

Uso:
  pip install anthropic
  export ANTHROPIC_API_KEY=sua_chave
  python3 server.py   ->  http://127.0.0.1:7778
Sem chave, o painel funciona normalmente; só as perguntas livres ao OTO ficam desligadas.
"""
import json, os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.dirname(os.path.abspath(__file__))
MODEL = os.environ.get("OTO_MODEL", "claude-sonnet-5-5")
_client = None


def ask(msgs):
    global _client
    if not os.environ.get("ANTHROPIC_API_KEY"):
        raise RuntimeError("Defina ANTHROPIC_API_KEY para conversar sobre qualquer assunto")
    import anthropic
    _client = _client or anthropic.Anthropic()
    r = _client.messages.create(
        model=MODEL, max_tokens=1500,
        system="\n\n".join(m["content"] for m in msgs if m["role"] == "system"),
        messages=[m for m in msgs if m["role"] in ("user", "assistant")],
    )
    return "".join(b.text for b in r.content if b.type == "text").strip() or "Fiquei sem resposta agora."


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)

    def _json(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)

    def do_POST(self):
        if self.path != "/api/chat":
            return self._json(404, {"error": "rota não existe"})
        try:
            msgs = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}").get("messages")
            if not isinstance(msgs, list) or not msgs or not all(isinstance(m, dict) and m.get("role") in ("system", "user", "assistant") and isinstance(m.get("content"), str) for m in msgs):
                return self._json(400, {"error": "envie messages"})
            sys_msgs = [m for m in msgs if m["role"] == "system"][:1]
            return self._json(200, {"reply": ask(sys_msgs + [m for m in msgs if m["role"] != "system"][-20:])})
        except Exception as e:
            return self._json(502, {"error": str(e)})


if __name__ == "__main__":
    print("OTO Painel em http://127.0.0.1:7778")
    ThreadingHTTPServer(("127.0.0.1", 7778), H).serve_forever()  # só no próprio computador
