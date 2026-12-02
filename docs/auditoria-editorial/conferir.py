"""Confere os denominadores da auditoria e os links públicos contra o app local."""

import csv
import json
import subprocess
import tempfile
from collections import Counter
from pathlib import Path
from zipfile import ZipFile

PASTA = Path(__file__).resolve().parent
APP = PASTA.parents[1] / "dist"


def linhas(nome):
    with (PASTA / nome).open(encoding="utf-8", newline="") as arquivo:
        return list(csv.DictReader(arquivo))


def indice(pasta, chaves):
    programa = """
const fs = require('node:fs');
const path = require('node:path');
const dir = process.argv[1];
const editions = require(path.join(dir, 'edition-model.js'));
const catalog = require(path.join(dir, 'catalog.json'));
const fair = require(path.join(dir, 'feira.json'));
const credits = catalog.people.flatMap(p => p.works.map(w => ({...w, author:p.name})));
const index = editions.index(credits, fair);
const works = index.select(credits);
const keys = JSON.parse(fs.readFileSync(0,'utf8'));
const mapped = keys.map(key => {
  const w = index.find(key);
  return w ? [editions.id(w), w.title] : null;
});
console.log(JSON.stringify({profiles:catalog.people.length, credits:credits.length,
  works:works.length, priced:works.filter(w => w.price || index.locations(w).some(p => p.price)).length, mapped}));
"""
    resultado = subprocess.run(
        ["node", "-e", programa, str(pasta)], input=json.dumps(chaves),
        text=True, capture_output=True, check=True,
    )
    return json.loads(resultado.stdout)


def conferir():
    edicoes = linhas("edicoes.csv")
    creditos = linhas("catalogo.csv")
    precos = linhas("precos.csv")
    ids = [e["id_inicial"] for e in edicoes]
    assert len(ids) == len(set(ids)) == 789
    assert sorted(int(c["n"]) for c in creditos) == list(range(1, 865))
    assert set(ids) == {c["id_inicial"] for c in creditos}
    assert {e["id_inicial"] for e in edicoes if e["preco_inicial"] == "sim"} == {
        p["id_inicial"] for p in precos if p["universo"] == "base"
    }
    with tempfile.TemporaryDirectory() as tmp, ZipFile(PASTA / "base-inicial.zip") as arquivo:
        pasta = Path(tmp)
        for nome in ["catalog.json", "feira.json", "edition-model.js", "fair-model.js"]:
            (pasta / nome).write_bytes(arquivo.read("dist/" + nome))
        antes = indice(pasta, ids)
    assert (antes["profiles"], antes["credits"], antes["works"], antes["priced"]) == (404, 864, 789, 81)
    assert [v[0] for v in antes["mapped"]] == ids
    atual = indice(APP, ids)
    assert atual["mapped"] == [[e["id_atual"], e["titulo_exibido"]] for e in edicoes]
    assert atual["works"] == len({e["id_atual"] for e in edicoes})
    assert atual["credits"] == len(creditos)
    assert atual["priced"] == len({e["id_atual"] for e in edicoes if e["preco_atual"]})
    for item in creditos:
        assert all(item[campo] for campo in ("titulo_status", "credito_status", "funcao_status"))
    print(f'{len(edicoes)} fichas de origem → {atual["works"]} edições. {len(creditos)} relações.')
    print(f'{antes["priced"]} fichas com preço no início, {atual["priced"]} ao final.')
    print("Títulos por decisão", dict(Counter(e["titulo_status"] for e in edicoes)))
    print("Vínculos por decisão", dict(Counter(c["credito_status"] for c in creditos)))


if __name__ == "__main__":
    conferir()
