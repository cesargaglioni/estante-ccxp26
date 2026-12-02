# Observabilidade (Vercel Hobby, sem custo)

O guia é estático: não há funções, então não há logs de execução para ler. O que dá para observar de graça:

| O quê | Onde | Estado |
| --- | --- | --- |
| Visitas e uso por tela/ação | Vercel > estante26 > Analytics (páginas virtuais `/uso/…`, ver `docs/funil-da-feira.md`) | Ativo desde a 1.1.0 |
| Web Vitals reais (LCP, CLS, INP, FCP, TTFB) dos visitantes | Vercel > estante26 > Speed Insights | Script em `dist/uso.js`; precisa do clique **Enable** no painel |
| Guia no ar durante a feira | GitHub Actions, workflow "Guia no ar" (`.github/workflows/uptime.yml`), a cada 10 min de 2 a 7/12 | Só roda depois que o arquivo estiver na `main` |
| Deploy com falha | E-mail da Vercel (Account Settings > Notifications) e o check da Vercel no GitHub | Padrão da conta |
| Requisições, status e banda | Vercel > estante26 > Observability / Usage | Sem configuração |

## Speed Insights

`dist/uso.js` carrega `/_vercel/speed-insights/script.js` com as mesmas regras da Web Analytics: só em `estante26.vercel.app`, nunca com Do Not Track/GPC, nunca em navegador automatizado. O endereço enviado é sempre a raiz (`beforeSend`), porque o fragmento pode carregar uma lista compartilhada (`#lista=…`). Navegações por fragmento não geram medição extra (`data-soft-navs="false"`).

No Hobby, ao chegar ao limite mensal de pontos a coleta para; não há cobrança.

## Checagem "Guia no ar"

Confere, de fora da Vercel, que `/` responde 200 sem redirecionamento e é o guia, que `feira-sw.js` e `offline-model.js` são da mesma geração da página, e que `feira.json` e `catalog.json` da geração atual são JSON válidos com dados. Cada pedido tenta 3 vezes antes de falhar, para não acusar uma oscilação de rede do próprio GitHub.

O GitHub só roda agendamentos da branch padrão (`main`) e pode atrasar alguns minutos. Quando falha, avisa por e-mail quem fez o último commit do arquivo na `main` (GitHub > Settings > Notifications > Actions). Para rodar na hora: Actions > Guia no ar > Run workflow.
