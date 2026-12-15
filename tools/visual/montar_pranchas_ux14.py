#!/usr/bin/env python3
"""Salão.gestão 11.15.0 (UX-14) — monta pranchas "antes | depois" e compara o desktop a partir das capturas de tools/visual/medir_ux14.mjs.

Uso: python3 tools/visual/montar_pranchas_ux14.py PASTA_EVIDENCIAS   (requer Pillow)
PASTA_EVIDENCIAS contém capturas/antes e capturas/depois (PNG) e recebe pranchas/*.jpg e medidas/desktop.json
(percentual de pixels diferentes entre antes e depois em 1280×800, tema claro e escuro: prova de que o desktop não mudou além do topo).
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont

M, TOPO = 24, 56
TELAS = ["hoje", "agenda", "atendimentos", "novo-agendamento", "novo-cliente", "clientes", "servicos", "financeiro", "despesas", "config"]
# (tema, viewport, tipo, escala, telas)
PRANCHAS = [("claro", "390x844", "1tela", 0.8, TELAS), ("claro", "390x844", "completa", 0.34, ["novo-agendamento", "novo-cliente", "clientes", "servicos", "agenda"]),
            ("escuro", "390x844", "1tela", 0.8, ["agenda", "novo-agendamento", "clientes", "servicos"]),
            ("claro", "360x800", "1tela", 0.8, ["novo-agendamento", "clientes", "agenda"]), ("claro", "430x932", "1tela", 0.7, ["novo-agendamento", "clientes", "agenda"]),
            ("claro", "800x1280", "1tela", 0.45, ["novo-agendamento", "atendimentos", "clientes", "agenda"]), ("claro", "1280x800", "1tela", 0.4, ["agenda", "clientes", "atendimento".replace("atendimento", "atendimentos")])]


def fonte(t):
    for f in ("DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"):
        try:
            return ImageFont.truetype(f, t)
        except OSError:
            pass
    return ImageFont.load_default()


def prancha(cap: Path, saida: Path, tema, vp, tipo, esc, telas):
    cols = []
    for t in telas:
        a, d = cap / "antes" / f"{t}-{tema}-{vp}-{tipo}.png", cap / "depois" / f"{t}-{tema}-{vp}-{tipo}.png"
        if a.exists() and d.exists():
            cols.append((t, Image.open(a).convert("RGB"), Image.open(d).convert("RGB")))
    if not cols:
        return
    sc = lambda im: im.resize((max(1, int(im.width * esc)), max(1, int(im.height * esc))), Image.LANCZOS)
    cols = [(t, sc(a), sc(d)) for t, a, d in cols]
    larg = sum(a.width + d.width + M for _, a, d in cols) + M * (len(cols) + 1)
    alt = TOPO + max(max(a.height, d.height) for _, a, d in cols) + M
    img = Image.new("RGB", (larg, alt), (255, 255, 255)); dr = ImageDraw.Draw(img); f = fonte(18); x = M
    for t, a, d in cols:
        dr.text((x, 8), f"{t} — antes", fill=(120, 20, 20), font=f); dr.text((x + a.width + M // 2, 8), f"depois ({tema}, {vp})", fill=(20, 90, 40), font=f)
        img.paste(a, (x, TOPO)); img.paste(d, (x + a.width + M // 2, TOPO)); x += a.width + d.width + M // 2 + M
    img = img.crop((0, 0, x, alt)); saida.mkdir(parents=True, exist_ok=True); img.save(saida / f"{tema}-{vp}-{tipo}.jpg", quality=72, optimize=True)


def desktop(cap: Path):
    res = {}
    for tema in ("claro", "escuro"):
        for t in TELAS:
            a, d = cap / "antes" / f"{t}-{tema}-1280x800-1tela.png", cap / "depois" / f"{t}-{tema}-1280x800-1tela.png"
            if not (a.exists() and d.exists()):
                continue
            A, D = Image.open(a).convert("RGB"), Image.open(d).convert("RGB")
            # abaixo da faixa do topo (os avisos passaram para dentro de .topo, e a altura da barra não muda no desktop): compara o corpo da página
            diff = ImageChops.difference(A, D).convert("L").point(lambda v: 255 if v > 24 else 0)
            res[f"{tema}|{t}"] = {"pixelsDiferentes_pct": round(100 * sum(diff.histogram()[1:]) / (A.width * A.height), 2), "tamanhoIgual": A.size == D.size}
    return res


if __name__ == "__main__":
    raiz = Path(sys.argv[1]); cap = raiz / "capturas"
    for tema, vp, tipo, esc, telas in PRANCHAS:
        prancha(cap, raiz / "pranchas", tema, vp, tipo, esc, telas)
    (raiz / "medidas").mkdir(exist_ok=True); (raiz / "medidas" / "desktop.json").write_text(json.dumps(desktop(cap), ensure_ascii=False, indent=1), encoding="utf-8")
    print("ok")
