#!/usr/bin/env python3
"""Salão.gestão 11.16.0 (UX-15) — monta as pranchas "antes | depois" do cartão de Clientes e compara as demais telas pixel a pixel.

Uso: python3 tools/visual/montar_pranchas_ux15.py PASTA   (requer Pillow)
PASTA contém capturas/antes e capturas/depois (PNG de tools/visual/medir_ux15.mjs) e recebe pranchas/*.jpg e medidas/outras-telas.json
(pixels diferentes entre antes e depois nas 9 telas fora de Clientes, página inteira, 390×844, 760×1000, 800×1280 e 1280×800, com o rótulo de versão do rodapé mascarado nas duas capturas, e a área da diferença). Esperado: 0 pixel diferente. Sem a máscara,
o único pixel que muda é o rótulo
«versão 11.15.0 → 11.16.0» do rodapé.
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont

VPS = ["320x640", "390x844", "760x1000", "761x1000", "800x1280", "1280x800"]
ESTADOS = ["repouso", "hover", "pressionado", "foco"]
OUTRAS = ["hoje", "agenda", "atendimentos", "novo-agendamento", "novo-cliente", "servicos", "financeiro", "despesas", "config"]


def fonte(t):
    for f in ("DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"):
        try:
            return ImageFont.truetype(f, t)
        except OSError:
            pass
    return ImageFont.load_default()


def main(pasta):
    raiz = Path(pasta)
    (raiz / "pranchas").mkdir(exist_ok=True)
    (raiz / "medidas").mkdir(exist_ok=True)
    f = fonte(15)
    for vp in VPS:
        for tema in ("claro", "escuro"):
            linhas = []
            for e in ESTADOS:
                a, d = raiz / f"capturas/antes/clientes-{vp}-{tema}-{e}.png", raiz / f"capturas/depois/clientes-{vp}-{tema}-{e}.png"
                if a.exists() and d.exists():
                    linhas.append((e, Image.open(a).convert("RGB"), Image.open(d).convert("RGB")))
            if not linhas:
                continue
            w = linhas[0][1].width
            m, topo, rot = 16, 44, 110
            alt = topo + sum(max(x[1].height, x[2].height) + m for x in linhas) + m
            img = Image.new("RGB", (rot + 2 * w + 3 * m, alt), "#ffffff" if tema == "claro" else "#2a2220")
            dr = ImageDraw.Draw(img)
            cor = "#222222" if tema == "claro" else "#f1e6e2"
            dr.text((rot + m, 12), f"ANTES (main cad369b)  —  Clientes {vp} {tema}", font=f, fill=cor)
            dr.text((rot + 2 * m + w, 12), "DEPOIS (11.16.0)", font=f, fill=cor)
            y = topo
            for e, a, d in linhas:
                h = max(a.height, d.height)
                dr.text((m, y + h // 2 - 8), e, font=f, fill=cor)
                img.paste(a, (rot + m, y))
                img.paste(d, (rot + 2 * m + w, y))
                y += h + m
            img.save(raiz / f"pranchas/clientes-{vp}-{tema}.jpg", quality=82)
    # demais telas: pixels diferentes
    res = {}
    for dim in ("390x844", "760x1000", "800x1280", "1280x800"):
        for t in OUTRAS:
            a, d = raiz / f"capturas/antes/outra-{dim}-{t}.png", raiz / f"capturas/depois/outra-{dim}-{t}.png"
            if not (a.exists() and d.exists()):
                continue
            ia, id_ = Image.open(a).convert("RGB"), Image.open(d).convert("RGB")
            if ia.size != id_.size:
                res[f"{dim}-{t}"] = {"mesmo_tamanho": False, "antes": ia.size, "depois": id_.size}
                continue
            diff = ImageChops.difference(ia, id_).convert("L").point(lambda v: 255 if v else 0)
            n = sum(1 for p in diff.get_flattened_data() if p) if hasattr(diff, "get_flattened_data") else sum(1 for p in diff.getdata() if p)
            res[f"{dim}-{t}"] = {"mesmo_tamanho": True, "pixels_diferentes": n, "percentual": round(100 * n / (ia.width * ia.height), 4), "area_da_diferenca": diff.getbbox()}
    (raiz / "medidas/outras-telas.json").write_text(json.dumps(res, indent=2, ensure_ascii=False))
    print(json.dumps({k: v.get("pixels_diferentes") for k, v in res.items()}))


main(sys.argv[1])
