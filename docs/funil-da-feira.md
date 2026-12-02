# Funil de uso durante a feira

Leitura diária, de 3 a 6/12/2026, do uso anônimo do guia. A fonte é o Vercel Web Analytics (plano Hobby), que conta visitantes e páginas virtuais `/uso/…` enviadas por `dist/uso.js`. Nada digitado, nenhuma mesa e nenhuma parada é enviado; só o nome da tela ou da ação.

## Os cinco sinais

| Sinal | Como ler | Caminhos |
|---|---|---|
| 1. Visitas | Visitantes do dia | `/` |
| 2. Quem salvou algo | Visitantes de `salvar` ÷ visitas | `/uso/acao/salvar` |
| 3. Offline pronto | Maior valor entre `offline-pronto` e `guia-offline-salvo`, ÷ visitas (o painel não soma visitantes únicos de dois caminhos) | `/uso/acao/offline-pronto`, `/uso/contexto/guia-offline-salvo` |
| 4. Telas mais usadas no pavilhão | Visitantes por tela das 10h às 20h (São Paulo), em ordem | `/uso/tela/*` |
| 5. Busca por mesa | Visitantes que buscaram um código de mesa no campo ou no mapa, ÷ visitantes que buscaram | `/uso/acao/busca-mesa`, `/uso/acao/mapa-buscar-mesa`, `/uso/acao/busca-feira`, `/uso/acao/busca` |

Sinais de apoio a partir da 1.3.0: `lembrar`, `lembrar-todas`, `marcar-visita`, `compartilhar-lista`, `juntar-lista`, `agenda-atualizada` e a tela `lista-compartilhada`.

## Consulta

Uma vez por dia, no fim da tarde (por volta das 18h), com a ferramenta `aggregate_pageviews` do MCP da Vercel:

- projeto `prj_7TJnR3U2Iifd84azimKsKwnsNrPs`, time `team_f9JQkz7xexAFgkUGuvO8CX1B`;
- `by: ["requestPath"]`, `limit: 60`, do início do dia (00h de São Paulo, `-03:00`) até a hora da consulta;
- para o sinal 4, repetir com `filter: "startswith(requestPath,'/uso/tela/')"` e o intervalo das 10h às 20h.

Testes com navegador automatizado não contam: o script da Vercel ignora navegadores headless.

## Resumo diário

Registrar em `docs/funil/AAAA-MM-DD.md`, neste formato:

```
# Funil · Qui 03/12
Visitas: 120
Salvou algo: 38 (32%)
Offline pronto: 90 (75%)
Telas no pavilhão: hoje 80 · mapa 61 · busca-feira 40 · paradas 22 · autografos 10
Busca por mesa: 14 de 35 que buscaram (40%)
Decisão: sem mudança. (ou a mudança e o porquê)
```

## Depois da feira

O Hobby guarda só um mês. Até 31/12, exportar os quatro resumos e uma consulta de 3 a 6/12 completa para `docs/funil/` e fechar com uma nota de aprendizados.
