#!/usr/bin/env python3
"""Salão.gestão 11.13.0 (B9) — monta pranchas "antes | depois" a partir das capturas de tools/visual/medir_b9.mjs.

Uso: python3 tools/visual/montar_pranchas_b9.py CAPTURAS SAIDA   (requer Pillow)
CAPTURAS é a pasta capturas/ gerada pela ferramenta (as medidas ficam ao lado, em ../medidas/); SAIDA recebe as
pranchas em JPEG.
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FUNDO, TINTA, M = (236, 232, 226), (40, 30, 34), 12
TELAS = [("hoje", "Hoje"), ("financeiro-aba-pendencias", "Financeiro › A receber (Registrar pagamento)"), ("painel", "Painel"), ("atendimento-ID", "Atendimento com saldo")]
DIALOGOS = [("cancelar", "Cancelar atendimento"), ("cancelar-com-valor", "Cancelar com R$ 50,00 recebido"), ("foi-realizado", "Foi realizado (pendência)"),
            ("excluir-cliente", "Excluir cliente sem atendimentos"), ("excluir-cliente-com-atendimentos", "Excluir cliente com atendimentos"), ("excluir-despesa", "Excluir despesa")]
CAIXA = [("hoje", "Hoje"), ("clientes", "Clientes"), ("painel", "Painel"), ("financeiro", "Financeiro"), ("atendimento-novo", "Novo agendamento"), ("servico-novo", "Novo serviço"),
         ("atendimento-ID", "Atendimento"), ("dados", "Dados e backup")]


def fonte(tam):
    """Fonte TrueType com acentos; sem ela, a fonte embutida do Pillow (os títulos perdem os acentos)."""
    for f in ("DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "LiberationSans-Regular.ttf", "Arial.ttf"):
        try:
            return ImageFont.truetype(f, tam)
        except OSError:
            pass
    return ImageFont.load_default()


FT, FR = fonte(16), fonte(13)


def abrir(p):
    return Image.open(p).convert("RGB") if p.exists() else None


def prancha(linhas, titulo, destino, largura_max=None, rotulos_col=None):
    """linhas: lista de (rótulo, [imagem, texto ou None, ...]); colunas lado a lado, linhas empilhadas. Um texto no lugar
    da imagem explica a célula vazia; None escreve "(sem captura)"."""
    img = lambda x: isinstance(x, Image.Image)
    ncol = max(len(c) for _, c in linhas)
    larg = [max((c[i].width for _, c in linhas if i < len(c) and img(c[i])), default=0) for i in range(ncol)]
    larg = [max(w, 160) for w in larg]
    alt = [max((im.height for im in c if img(im)), default=40) for _, c in linhas]
    topo = 32 + (18 if rotulos_col else 0)
    W, H = sum(larg) + M * (ncol + 1), topo + sum(alt) + len(linhas) * (M + 18) + M
    out = Image.new("RGB", (W, H), FUNDO); d = ImageDraw.Draw(out); d.text((M, 6), titulo, fill=TINTA, font=FT)
    if rotulos_col:
        x = M
        for i, r in enumerate(rotulos_col):
            d.text((x, 30), r, fill=TINTA, font=FR); x += larg[i] + M
    y = topo
    for (rot, cols), h in zip(linhas, alt):
        d.text((M, y), rot, fill=TINTA, font=FR); y += 18; x = M
        for i, im in enumerate(cols):
            if img(im):
                out.paste(im, (x, y))
            else:
                d.text((x, y + 4), im or "(sem captura)", fill=TINTA, font=FR)
            x += larg[i] + M
        y += h + M
    if largura_max and out.width > largura_max:
        out = out.resize((largura_max, round(out.height * largura_max / out.width)), Image.LANCZOS)
    out.save(destino, "JPEG", quality=68, optimize=True)


def recortar(im, caixa, margem=16):
    """Só a faixa do diálogo (com a margem), na largura toda da janela: mostra onde ele fica e que cabe."""
    if im is None or not caixa:
        return im
    return im.crop((0, max(0, caixa["top"] - margem), im.width, min(im.height, caixa["bottom"] + margem)))


def main(cap, saida):
    cap, saida = Path(cap), Path(saida); saida.mkdir(parents=True, exist_ok=True)
    ab = ("antes", "depois")
    # Menu, atalhos e a aba que "Registrar pagamento" abre (1280 px, tema claro)
    prancha([("menu (1280 px)", [abrir(cap / "rotulos" / f"{l}-menu-1280.jpg") for l in ab])],
            "B9 menu: antes (11.12.0) | depois (11.13.0) — os nomes do menu são os títulos das telas", saida / "menu-1280.jpg")
    prancha([(f"{l} {w}px", [abrir(cap / "rotulos" / f"{l}-atalhos-{w}.jpg")]) for w in (768, 1150, 1280) for l in ab],
            "B9 atalhos da tela Hoje (os mesmos do botão + e da paleta): antes | depois em 768, 1150 e 1280 px", saida / "atalhos.jpg", 1600)
    prancha([(l, [abrir(cap / "rotulos" / f"{l}-financeiro-a-receber-1280.jpg")]) for l in ab],
            "B9 Registrar pagamento abre Financeiro › aba de valores a receber: antes \"Pendências\" | depois \"A receber\"", saida / "financeiro-a-receber-1280.jpg", 1600)
    # Telas: antes (linha de cima) | depois (linha de baixo) no celular; antes | depois lado a lado no tablet e desktop
    for tema in ("claro", "escuro"):
        for w in (320, 390):
            prancha([(l, [abrir(cap / "telas" / f"{l}-{tema}-{w}-{k}.jpg") for k, _ in TELAS]) for l in ab],
                    f"B9 telas {w}px, tema {tema}: antes (cima) | depois (baixo) — primeira tela", saida / f"telas-{tema}-{w}.jpg", 2600, [r for _, r in TELAS])
        for w in (768, 1280):
            prancha([(r, [abrir(cap / "telas" / f"{l}-{tema}-{w}-{k}.jpg") for l in ab]) for k, r in TELAS],
                    f"B9 telas {w}px, tema {tema}: antes | depois — primeira tela", saida / f"telas-{tema}-{w}.jpg", 2000, ["antes (11.12.0)", "depois (11.13.0)"])
    # Diálogos: recortados na faixa do diálogo (390 px, dois temas) e a janela inteira em 320 px
    med = json.loads((cap.parent / "medidas" / "dialogos.json").read_text(encoding="utf-8")) if (cap.parent / "medidas" / "dialogos.json").exists() else {"cenas": []}
    caixa = {(c["tema"], c["largura"], c["dialogo"], l): c[l]["caixa"] for c in med["cenas"] for l in ab if c.get(l)}
    for tema in ("claro", "escuro"):
        lista = DIALOGOS + ([("observacoes", "Observações depois de Concluir")] if tema == "claro" else [])
        prancha([(r, [recortar(abrir(cap / "dialogos" / f"{l}-{tema}-390-{k}.jpg"), caixa.get((tema, 390, k, l))) for l in ab]) for k, r in lista],
                f"B9 diálogos 390px, tema {tema}: antes | depois", saida / f"dialogos-{tema}-390.jpg", None, ["antes (11.12.0)", "depois (11.13.0)"])
    prancha([(l, [abrir(cap / "dialogos" / f"{l}-claro-320-{k}.jpg") for k, _ in DIALOGOS]) for l in ab],
            "B9 diálogos em 320px (janela inteira), tema claro: antes (cima) | depois (baixo)", saida / "dialogos-claro-320.jpg", 2600, [r for _, r in DIALOGOS])
    # Caixa: topo das telas (sobrancelhas e botões) e rodapé dos formulários
    prancha([(l, [abrir(cap / "caixa" / f"{l}-{k}-topo.jpg") for k, _ in CAIXA]) for l in ab],
            "B9 caixa 390px: antes (cima) | depois (baixo) — sobrancelhas em maiúsculas pela CSS, botões em caixa normal", saida / "caixa-390.jpg", 2600, [r for _, r in CAIXA])
    rodapes = [(r, [abrir(cap / "caixa" / f"{l}-{k}-rodape.jpg") for l in ab]) for k, r in CAIXA if (cap / "caixa" / f"depois-{k}-rodape.jpg").exists()]
    if rodapes:
        prancha(rodapes, "B9 rodapé dos formulários 390px: antes | depois (\"Sair sem salvar\")", saida / "formularios-390.jpg", None, ["antes (11.12.0)", "depois (11.13.0)"])


if __name__ == "__main__":
    main(*sys.argv[1:3])
