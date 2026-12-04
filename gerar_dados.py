"""Gera dados FICTÍCIOS para a demonstração (data.js e ads.js). Nenhum número é real."""
import json, random
random.seed(7)
LOJAS = ["Brasa Burger", "Pizza da Praça", "Smash House", "Dog do Bairro", "Forno Rústico", "Burger Lab", "Sabor Caseiro",
         "Mestre do Lanche", "Pizza Nostra", "Grill 77", "Point do Açaí", "Cantina Bella", "Lanche Express", "Sushi Leve"]
contas, ads = [], []
for i, n in enumerate(LOJAS):
    cid = str(9000000000 + i * 1111)
    spent = round(random.uniform(300, 2400), 2) if i < 13 else 0
    cpa = random.choice([4, 5, 6, 7, 8, 9, 12, 16, 25])
    buys = int(spent / cpa) if spent else 0
    value = round(buys * random.uniform(45, 90), 2)
    impr = int(spent * random.uniform(90, 160)); clicks = int(impr * random.uniform(.006, .02))
    contas.append([n, cid, spent, buys, value, impr, int(impr / random.uniform(3, 7)), clicks])
    for j in range(random.randint(3, 8) if spent else 0):
        camp = random.choice(["[VND] [FUNDO] COMPRA [CBO] [FDS]", "[VND] [FUNDO] COMPRA [CBO] [SEMANA]", "[TRF] [TOPO] VISITA IG", "[ENG] [MEIO] ENG POST"])
        s = round(random.uniform(5, 260), 2)
        b = 0 if camp.startswith(("[TRF]", "[ENG]")) else max(0, int(s / random.choice([4, 6, 8, 11, 18, 40, 999])))
        im = int(s * random.uniform(90, 160))
        ads.append([cid, camp, random.choice(["ABERTO 3KM", "INTERESSES 3KM", "QUENTE 30D"]), f"AD{j+1:02d} {random.choice(['VIDEO', 'FLYER', 'CARROSSEL', 'UGC'])}",
                    s, b, round(b * random.uniform(45, 90), 2), im, int(im * random.uniform(.005, .02)), round(random.uniform(1.1, 4.8), 2), str(100000 + i * 100 + j)])
open("data.js", "w").write("// Dados FICTÍCIOS de demonstração (gerados por gerar_dados.py).\nwindow.PAINEL_DATA = " + json.dumps(
    {"atualizadoEm": "2026-12-04T08:00:00-03:00", "periodo": "Últimos 30 dias", "contas": contas, "semDados": []}, ensure_ascii=False, indent=1) + ";\n")
open("ads.js", "w").write("// Anúncios FICTÍCIOS: [conta, campanha, conjunto, anúncio, investido, compras, valor, impressões, cliques, frequência, id]\nwindow.PAINEL_ADS = " + json.dumps(ads, ensure_ascii=False) + ";\n")
print(len(contas), len(ads))
