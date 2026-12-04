# OTO Painel

Painel de controle pessoal com um assistente de IA chamado **OTO**. Qualquer pessoa pode criar a própria conta: o OTO pergunta o nome e como prefere que ele fale, e depois você cria até 3 perfis, cada um com seu propósito (pesquisas, estudos, programação, finanças, diversão, anúncios...). O OTO pesquisa sobre qualquer assunto e adapta as sugestões ao perfil. Na versão da Netlify cada pessoa tem login com e-mail e senha (Netlify Functions + Netlify Blobs, senhas com scrypt), e a conta e os perfis ficam salvos na nuvem. No GitHub Pages a conta fica só no navegador. Ao abrir, você vê uma abertura animada e escolhe o perfil, como na tela "Quem está assistindo?" de um streaming:

- **Trabalho**: acompanha contas de anúncio (Meta Ads), com visão geral, relatório por loja, o que pausar, o que escalar e lista de tarefas.
- **Pessoal**: diversão, pesquisas, estudos, programação e atalhos que você mesmo adiciona.

O OTO fica na tela inicial, com ondas de voz animadas em canvas. Ele responde na hora aos comandos do painel ("o que pausar?", "como está a Loja Centro?") e manda as outras perguntas para o Claude. Também fala em voz alta e ouve pelo microfone, se o navegador permitir.

> Os números deste repositório são **fictícios** (gerados por `gerar_dados.py`).

## Feito com IA

Este projeto foi criado com **gerenciamento de IA**: eu defini a ideia, o visual e as regras, e conduzi um agente de IA (Claude Code) que escreveu o código. Depois eu testei e pedi as correções até chegar no resultado. O foco foi aprender a dirigir uma IA como parte do time: descrever bem o problema, revisar o que ela entrega e decidir.

## Como rodar

Sem IA (só o painel):
```bash
python3 -m http.server 7778
```

Com o OTO respondendo qualquer assunto:
```bash
pip install anthropic
export ANTHROPIC_API_KEY=sua_chave
python3 server.py
```
Depois abra http://127.0.0.1:7778. A chave fica só no servidor e nunca vai para o navegador.

## Tecnologias

HTML, CSS e JavaScript puros, sem build. Usa canvas para as ondas e a Web Speech API para voz e microfone. O servidor é Python (`http.server`) com o SDK da Anthropic.

## Atalhos

`P` troca o perfil · `0`–`4` trocam a tela · `N` cria uma tarefa · `/` busca · `?` abre a ajuda

## Segurança
- Senhas e códigos de recuperação guardados só como hash (scrypt com sal).
- "Esqueci minha senha" com código de recuperação mostrado uma única vez no cadastro.
- 5 tentativas erradas bloqueiam o e-mail por 15 minutos.
- Trocar a senha ou "sair de todos os aparelhos" invalida as sessões antigas.
- Excluir conta apaga tudo do servidor.
- Cabeçalhos de segurança (CSP, X-Frame-Options, HSTS) em `_headers`.

## Créditos
Avatares 3D: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) da Microsoft, licença MIT.
