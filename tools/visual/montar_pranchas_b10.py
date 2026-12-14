#!/usr/bin/env python3
"""Salão.gestão 11.14.0 (B10) — monta pranchas "antes | depois" da tela Hoje a partir das capturas de tools/visual/medir_b10.mjs.

Uso: python3 tools/visual/montar_pranchas_b10.py CAPTURAS SAIDA   (requer Pillow)
CAPTURAS é a pasta capturas/ gerada pela ferramenta; SAIDA recebe as pranchas em JPEG: hoje-<tema>-<largura>-1atela.jpg
(a primeira tela, no tamanho do aparelho) e hoje-<tema>-<largura>-completa.jpg (a página toda).
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ESCALA = {"1atela": {"320": 1.0, "390": 1.0, "768": 0.6, "1280": 0.5}, "completa": {"320": 0.5, "390": 0.5, "768": 0.4, "1280": 0.3}}
M, TOPO = 40, 80


def fonte(tam):
    for f in ("DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf", "Arial.ttf"):
        try:
            return ImageFont.truetype(f, tam)
        except OSError:
            pass
    return ImageFont.load_default()


def prancha(cap: Path, saida: Path, tema: str, w: str, tipo: str):
    ims = []
    for modo in ("antes", "depois"):
        im = Image.open(cap / f"hoje-{modo}-{tema}-{w}-{tipo}.png").convert("RGB")
        k = ESCALA[tipo][w]
        ims.append(im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS))
    a, b = ims
    fundo, tinta = ((255, 255, 255), (0, 0, 0)) if tema == "claro" else ((18, 18, 18), (240, 240, 240))
    out = Image.new("RGB", (a.width + b.width + 3 * M, max(a.height, b.height) + TOPO + M), fundo)
    d = ImageDraw.Draw(out)
    d.text((M, 20), f"ANTES (11.13.1) · {tema} · {w} px", fill=tinta, font=fonte(30))
    d.text((a.width + 2 * M, 20), f"DEPOIS (11.14.0) · {tema} · {w} px", fill=tinta, font=fonte(30))
    out.paste(a, (M, TOPO))
    out.paste(b, (a.width + 2 * M, TOPO))
    out.save(saida / f"hoje-{tema}-{w}-{tipo}.jpg", quality=82, optimize=True)


def main():
    cap, saida = Path(sys.argv[1]), Path(sys.argv[2])
    saida.mkdir(parents=True, exist_ok=True)
    for tema in ("claro", "escuro"):
        for w in ("320", "390", "768", "1280"):
            for tipo in ("1atela", "completa"):
                prancha(cap, saida, tema, w, tipo)
    print("pranchas em", saida)


if __name__ == "__main__":
    main()
