# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

HTML/CSS/JS estático em `dist/`, sem framework; publicação estática usa somente `dist/`. Dados em `dist/catalog.json` e `dist/feira.json`.

## Users

Visitante da CCXP26 em campo: fã de HQ andando pela feira (celular, muitas vezes com rede instável), que precisa achar artistas, obras e edições, montar uma lista pessoal de paradas e percorrer as mesas. Outros públicos não foram confirmados.

## Product Purpose

Guia da Estante CCXP26: catálogo de artistas, obras e edições com busca, agenda de sessões, mapa de mesas, lista pessoal de paradas e rota pelos corredores. Sucesso: o visitante chega à mesa certa, no horário certo, sabendo o que procura.

## Positioning

Guia editorial verificado: cada informação traz fonte e data, e o que não foi confirmado fica em aberto em vez de inferido. Funciona no navegador e pode ser instalado na tela inicial, com favoritos e rota guardados localmente e cópia offline automática.

## Operating Context

- Uso principal durante o evento, com a planta oficial como referência de coordenadas (p. 10).
- Favoritos, rota, preferências e valores pagos ficam apenas no navegador; a cópia offline se prepara sozinha na primeira visita com rede (pergunta antes em economia de dados) e guarda só recursos estáticos do site.
- Atalhos por fragmento: `#busca-feira`, `#agenda`, `#mapa=N08`, `#paradas`, `#rota`.
- Fluxo de desenvolvimento em GitFlow; histórico de versões publicado no rodapé (ver `AGENTS.md` e `docs/plano-do-changelog.md`).

## Capabilities and Constraints

- Créditos não são obras únicas: coautores e variantes são preservados.
- Preços são de loja ou catálogo, salvo indicação expressa.
- A presença do artista não implica venda ou lançamento no evento; não inferir venda pelo número da mesa.
- Origem da obra nunca é inferida pelo país do artista; pré-venda e lançamento na feira são campos independentes; ausência de evidência não significa ineditismo.
- Gênero é categoria editorial por crédito (vazio = "Sem classificação"), não formato nem status.
- Instagram só com correspondência confirmada de nome e mesa; na dúvida, sem link.
- Rota usa malha esquemática: não calcula metros, acessibilidade física, multidões nem horário real; sem horário publicado, não há conflito inventado.
- Idioma da interface: português do Brasil.

## Evidence on Hand

Catálogo e dados de feira em `dist/catalog.json` e `dist/feira.json`, com fontes (perfis oficiais da CCXP, catálogos editoriais, páginas de autores, anúncios datados) e trilha em `docs/auditoria-editorial`. Não há depoimentos nem métricas de uso; não fabricá-los.

## Product Principles

1. Verdade antes de completude: informação sem fonte ou data fica em aberto, nunca inferida.
2. Feito para o corredor: leitura rápida, uma mão, rede ruim; o essencial funciona offline.
3. Privacidade por padrão: dados pessoais ficam no navegador.
4. Cada afirmação distingue o que é fato, o que é anúncio e o que é desconhecido.

## Accessibility & Inclusion

Nenhum padrão formal confirmado. Uso móvel em ambiente cheio e iluminado exige alvos de toque amplos e contraste forte; a rota não cobre acessibilidade física, e isso deve permanecer explícito.
