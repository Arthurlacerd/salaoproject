#!/usr/bin/env python3
"""Salão.gestão 11.11.0 (B7) — monta pranchas "antes | depois" a partir das capturas de tools/visual/medir_tabelas.mjs.

Uso: python3 tools/visual/montar_pranchas_b7.py CAPTURAS SAIDA   (requer Pillow)
CAPTURAS é a pasta capturas/ gerada pela ferramenta; SAIDA recebe as pranchas em JPEG.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

TABELAS = ["clientes", "servicos", "financeiro", "despesas", "usuarios", "integridade"]
FUNDO, TINTA, M = (236, 232, 226), (40, 30, 34), 12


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


def prancha(linhas, titulo, destino, largura_max=None):
    """linhas: lista de (rótulo, [imagem ou None, ...]); colunas lado a lado, linhas empilhadas."""
    ncol = max(len(c) for _, c in linhas)
    larg = [max((c[i].width for _, c in linhas if i < len(c) and c[i]), default=0) for i in range(ncol)]
    alt = [max((im.height for im in c if im), default=0) for _, c in linhas]
    W, H = sum(larg) + M * (ncol + 1), sum(alt) + (len(linhas) + 1) * (M + 18) + 24
    out = Image.new("RGB", (W, H), FUNDO); d = ImageDraw.Draw(out); d.text((M, 6), titulo, fill=TINTA, font=FT)
    y = 32
    for (rot, cols), h in zip(linhas, alt):
        d.text((M, y), rot, fill=TINTA, font=FR); y += 18; x = M
        for i, im in enumerate(cols):
            if im: out.paste(im, (x, y))
            x += larg[i] + M
        y += h + M
    if largura_max and out.width > largura_max:
        out = out.resize((largura_max, round(out.height * largura_max / out.width)), Image.LANCZOS)
    out.save(destino, "JPEG", quality=68, optimize=True)


def main(cap, saida):
    cap, saida = Path(cap), Path(saida); saida.mkdir(parents=True, exist_ok=True)
    for tema in ("claro", "escuro"):
        for w in (761, 768, 900, 1024, 1099):  # tablet: antes | depois, seis tabelas
            prancha([(t, [abrir(cap / "tablet" / f"{l}-{tema}-{w}-{t}.jpg") for l in ("antes", "depois")]) for t in TABELAS],
                     f"B7 tablet {w}px, tema {tema}: antes (11.10.7) | depois (11.11.0)", saida / f"tablet-{tema}-{w}.jpg")
        for w in (1100, 1280):  # desktop preservado: depois no início | depois no fim da rolagem (sombra)
            prancha([(t, [abrir(cap / "tablet" / f"antes-{tema}-{w}-{t}.jpg"), abrir(cap / "tablet" / f"depois-{tema}-{w}-{t}.jpg"),
                          abrir(cap / "tablet" / f"depois-{tema}-{w}-{t}-fim.jpg")]) for t in TABELAS],
                     f"B7 desktop {w}px, tema {tema}: antes | depois no início | depois rolado até o fim", saida / f"desktop-{tema}-{w}.jpg", 2600)
        for w in (390, 760):  # Fase 0: cartões, antes | depois
            prancha([(t, [abrir(cap / "fase0" / f"{l}-{tema}-{w}-{t}.jpg") for l in ("antes", "depois")]) for t in TABELAS],
                     f"B7 Fase 0 {w}px, tema {tema}: antes | depois (cartões preservados)", saida / f"fase0-{tema}-{w}.jpg")
    for r in ("hoje", "clientes", "agenda-modo-semana"):  # faixa 700–760 (R2), página inteira a 730 px
        prancha([(r, [abrir(cap / "faixa-700-760" / f"{l}-claro-730-{r}.jpg") for l in ("antes", "depois")])],
                 f"B7 R2 730px ({r}): antes (regras de celular) | depois (tablet)", saida / f"faixa-730-{r}.jpg", 1600)


if __name__ == "__main__":
    main(*sys.argv[1:3])
