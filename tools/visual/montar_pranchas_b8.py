#!/usr/bin/env python3
"""Salão.gestão 11.12.0 (B8) — monta pranchas "antes | depois" a partir das capturas de tools/visual/medir_b8.mjs.

Uso: python3 tools/visual/montar_pranchas_b8.py CAPTURAS SAIDA   (requer Pillow)
CAPTURAS é a pasta capturas/ gerada pela ferramenta; SAIDA recebe as pranchas em JPEG.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FUNDO, TINTA, M = (236, 232, 226), (40, 30, 34), 12
SITUACOES = [("agendado", "Agendado"), ("andamento", "Em atendimento"), ("parcial", "Realizado com saldo"), ("pago", "Realizado e pago"), ("cancelado", "Cancelado"),
             ("pendAgendado", "Pendência (Agendado de dia anterior, na Agenda)")]
FAB = [("hoje", 700), ("hoje", 1500), ("atendimentos", 420), ("agenda", 900), ("atendimento-novo", 300), ("atendimento-ID-pagamento", 200)]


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
    da imagem explica a célula vazia; None escreve "(nada à vista)"."""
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
                d.text((x, y + 4), im or "(nada à vista)", fill=TINTA, font=FR)
            x += larg[i] + M
        y += h + M
    if largura_max and out.width > largura_max:
        out = out.resize((largura_max, round(out.height * largura_max / out.width)), Image.LANCZOS)
    out.save(destino, "JPEG", quality=68, optimize=True)


def reduzir(im, larg):
    return im.resize((larg, round(im.height * larg / im.width)), Image.LANCZOS) if im and im.width > larg else im


def main(cap, saida):
    cap, saida = Path(cap), Path(saida); saida.mkdir(parents=True, exist_ok=True)
    ab = ("antes", "depois")
    for tema in ("claro", "escuro"):
        # Hoje: a primeira tela (H1, H2) e a página inteira
        for w in (390, 1280):
            prancha([(f"primeira tela {w}px", [abrir(cap / "hoje" / f"{l}-{tema}-{w}.jpg") for l in ab])],
                     f"B8 Hoje {w}px, tema {tema}: antes (11.11.0) | depois (11.12.0)", saida / f"hoje-{tema}-{w}.jpg", 2600)
            prancha([(f"página inteira {w}px", [reduzir(abrir(cap / "hoje" / f"{l}-{tema}-{w}-inteira.jpg"), 640 if w > 700 else 390) for l in ab])],
                     f"B8 Hoje {w}px, página inteira, tema {tema}: antes | depois", saida / f"hoje-{tema}-{w}-inteira.jpg")
        prancha([(f"{w}px", [abrir(cap / "hoje" / f"{l}-{tema}-{w}.jpg") for l in ab]) for w in (320, 768)],
                 f"B8 Hoje 320 e 768px, tema {tema}: antes | depois (primeira tela)", saida / f"hoje-{tema}-320-768.jpg", 2000)
        # Agenda: data antes das pendências (A1), controles de data numa linha (A2)
        for w in (390, 1280):
            prancha([(f"primeira tela {w}px", [abrir(cap / "agenda" / f"{l}-{tema}-{w}.jpg") for l in ab])],
                     f"B8 Agenda {w}px, tema {tema}: antes | depois", saida / f"agenda-{tema}-{w}.jpg", 2600)
        prancha([("página inteira 390px", [abrir(cap / "agenda" / f"{l}-{tema}-390-inteira.jpg") for l in ab])],
                 f"B8 Agenda 390px, página inteira, tema {tema}: antes | depois", saida / f"agenda-{tema}-390-inteira.jpg")
        # Botão + (G5): a tela rolada, antes (linha de cima) | depois (linha de baixo)
        for w in (390, 320):
            prancha([(l, [abrir(cap / "fab" / f"{l}-{tema}-{w}-{r}-{y}.jpg") for r, y in FAB]) for l in ab],
                     f"B8 botão + {w}px, tema {tema}: antes (cima) | depois (baixo) — telas roladas e formulários", saida / f"fab-{tema}-{w}.jpg", 2600,
                     [f"{r} (rolada {y}px)" for r, y in FAB])
    # Cartões (H3, H7): um por situação, antes | depois | depois com "Mais ações" aberto
    for w in (390, 1280):
        prancha([(rot, [abrir(cap / "cartoes" / f"antes-{k}-{w}.jpg"), abrir(cap / "cartoes" / f"depois-{k}-{w}.jpg"),
                        abrir(cap / "cartoes" / f"depois-mais-{k}-{w}.jpg") or "uma ação só: à vista, sem menu"])
                 for k, rot in SITUACOES], f"B8 cartões {w}px (tema claro): antes | depois | depois com \"Mais ações\" aberto", saida / f"cartoes-{w}.jpg", 2600)
    # Atalhos (G5): uma linha compacta no tablet e no desktop; fora da tela Hoje no celular
    prancha([(f"{w}px", [abrir(cap / "atalhos" / f"{l}-{w}.jpg") or "fora da tela Hoje no celular: o botão + tem os cinco" for l in ab]) for w in (390, 700, 768, 1024, 1100, 1280)],
             "B8 atalhos da tela Hoje: antes | depois (no celular, o botão + tem os mesmos cinco)", saida / "atalhos.jpg", 2600)


if __name__ == "__main__":
    main(*sys.argv[1:3])
