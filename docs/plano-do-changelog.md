# Histórico de versões da Estante CCXP26

Quem abre o guia deve conseguir descobrir o que mudou desde a última visita, compartilhar a nota de uma versão e saber quando precisa agir, por exemplo, preparar de novo uma cópia offline. A página se chamará **Histórico de versões**. A aba **Lançamentos** já identifica os quadrinhos anunciados para a feira.

## Página do visitante

O rodapé do guia terá um link para `./changelog.html`. A página usará o CSS da Estante, terá um link de volta ao catálogo e trará a versão mais recente primeiro. Cada versão terá título, data de publicação, resumo curto e um endereço permanente como `./changelog.html#v1-2-0`. O HTML conterá o histórico completo e poderá ser lido mesmo com JavaScript desativado ou falha no carregamento do catálogo.

As notas serão escritas em português para quem usa o guia. Agrupar as mudanças por **Novidades**, **Correções** e **Atualizações do catálogo**, exibindo apenas os grupos com conteúdo. Em uma correção editorial, identificar a ficha afetada, o dado corrigido e sua fonte quando pertinente. Se a mudança afetar paradas salvas, links, compras ou a cópia offline, explicar o efeito e indicar a ação necessária.

## Como numerar as entregas

Adotar `MAJOR.MINOR.PATCH` para as versões públicas. O contrato de compatibilidade da Estante abrange os links compartilhados, as paradas e compras guardadas no aparelho, a rota salva e as colunas já publicadas no CSV. Em uma entrega com mudanças de tipos diferentes, vale o maior incremento aplicável. [Especificação do Versionamento Semântico](https://semver.org/lang/pt-BR/)

| Incremento | Quando usar na Estante | Exemplo |
| --- | --- | --- |
| `PATCH` | Correção que preserva os usos existentes, inclusive revisão de dado publicado. | Corrigir a mesa anunciada de uma obra e citar a fonte. |
| `MINOR` | Recurso novo compatível com links, dados e exportações existentes. | Acrescentar um filtro à busca mantendo os links já compartilhados. |
| `MAJOR` | Mudança incompatível no contrato público. | Remover uma coluna publicada do CSV. As notas identificam a coluna e explicam como adaptar a importação. |

Em 1 de dezembro de 2026, o remoto tinha apenas `main`, em `99c19e5`, e nenhuma tag. A proposta é abrir o histórico com **1.0.0** na primeira publicação pelo novo fluxo. A primeira nota apresenta o que está disponível e identifica as novidades efetivamente entregues nessa publicação. A data será a da entrega. O histórico anterior continua consultável no Git.

A geração numérica de [offline-model.js](../dist/offline-model.js) identifica o conjunto de arquivos da cópia offline. A data-base do catálogo e a data de uma revisão parcial identificam a cobertura editorial. Cada marcador conserva seu significado quando o guia ganha uma versão pública.

## Uma nota por versão

A fonte editorial proposta é `docs/releases/X.Y.Z.md`. Em cada feature, registrar o impacto no PR ou no commit. Na branch de release ou hotfix, reunir o que entrou desde a última tag, conferir as afirmações no guia e fechar a nota. Usar o mesmo Markdown para gerar o HTML público e o corpo da GitHub Release.

### Modelo de nota

```markdown
# X.Y.Z — AAAA-MM-DD

[Em uma ou duas frases, o que mudou para quem vai à feira.]

## Novidades
- [Recurso entregue e onde encontrá-lo.]

## Correções
- [Situação que falhava e o que acontece agora.]

## Atualizações do catálogo
- [Ficha, dado revisado e fonte.]

## Ação necessária
- [Quem precisa agir e o que fazer. Omitir a seção quando dispensável.]
```

## Implementação e aceite

| Etapa | Trabalho | Como conferir |
| --- | --- | --- |
| 1. Gerar o histórico | Criar um gerador Node que leia as notas, ordene as versões numericamente e escreva `dist/changelog.html`. Versionar o HTML gerado, pois a hospedagem serve `dist/` diretamente. | O gerador rejeita versões duplicadas, datas inválidas e divergência entre título e nome do arquivo. Duas execuções com as mesmas notas produzem o mesmo HTML. Uma verificação detecta HTML desatualizado. |
| 2. Integrar a navegação | Acrescentar o link no rodapé de [index.html](../dist/index.html). Usar títulos navegáveis, datas em `<time>` e âncoras baseadas na versão. | Com duas notas de teste, a mais recente aparece primeiro, inclusive para `1.10.0` e `1.9.0`. A nota antiga abre diretamente por URL. O retorno ao catálogo funciona em uma instalação em subdiretório. Conferir a leitura no celular e o percurso por teclado. |
| 3. Incluir na cópia offline | Adicionar o HTML ao inventário de [offline-model.js](../dist/offline-model.js). Em [feira-sw.js](../dist/feira-sw.js), reconhecer a página por um marcador próprio e conferir sua geração. Atualizar a geração do conjunto ao distribuir a página. | Depois de preparar o guia, abrir a nota por link direto sem rede. Se o servidor devolver a página inicial no endereço do histórico, o preparo deve falhar e a última cópia completa deve continuar utilizável. Cobrir os dois casos em [test-offline.mjs](../test-offline.mjs). |

## Quando trocar a geração offline

Desde a 1.5.1, o service worker entrega JS, CSS e imagens da cópia offline da geração atual sem esperar a rede; só a página e os JSONs (`feira.json`, `catalog.json`) continuam indo à rede primeiro. Por isso, **qualquer mudança em arquivo versionado da cópia** (os scripts e estilos com `?v=`, `capa-gibi.svg` e os ícones) só chega a quem já tem o guia se a release trocar a geração em `offline-model.js` e o `?v=` em `index.html`, `changelog.html`, `reportar.html` e `feira-sw.js`. A cópia nova é baixada inteira e publicada de uma vez, então nunca mistura arquivos de duas publicações. O job `geracao` do CI ([qa/generation-guard.mjs](../qa/generation-guard.mjs)) bloqueia PR para `main` que mude esses arquivos sem trocar a geração. Correções só de dados continuam sem nova geração (ver abaixo).

## Publicação pelo GitFlow

1. Abrir `release/X.Y.Z` a partir de `develop`, ou `hotfix/X.Y.Z` a partir da versão em produção em `main`. Confirmar o incremento, fechar a nota com a data prevista para a publicação e gerar o HTML. Se a data mudar antes de fechar a release, atualizar a nota e gerar a página novamente.
2. Rodar a validação de notas, conferir o HTML gerado e executar as verificações do guia descritas no [README](../README.md). Testar o conteúdo de `dist/` no navegador, incluindo o acesso offline.
3. Integrar em `main`. O workflow [Release](../.github/workflows/release.yml) cria a tag `X.Y.Z` no commit resultante e a GitHub Release “Versão X.Y.Z” com a nota, sem o título. Conferir se o nome do arquivo e o título da nota têm o mesmo número. Integrar as correções finais nas branches de desenvolvimento conforme o [GitFlow do repositório](../AGENTS.md).
4. Publicar o `dist/` do commit marcado e abrir a âncora da versão no site publicado. A GitHub Release já sai publicada pelo workflow; se a entrega falhar, corrigir com uma nova versão. A [configuração de hospedagem](../.openai/hosting.json) informa o diretório servido. A confirmação da entrega é a versão acessível no endereço público.

Uma correção posterior ao lançamento entra em uma nova versão, com uma nova nota e uma nova tag. O link da versão anterior continua levando ao registro original. [Modelo GitFlow](https://nvie.com/posts/a-successful-git-branching-model/)

## Correções de dados durante a feira (hotfix só de dados)

A partir da 1.3.0, uma correção em `dist/feira.json` ou `dist/catalog.json` chega ao visitante sem nova geração offline e sem trocar o endereço:

- com rede, o guia lê o JSON novo (servido com `no-cache`) e o service worker grava o arquivo validado na cópia offline da geração atual;
- na abertura com rede, cada sessão salva é comparada com a cópia guardada no aparelho (dia, horário, fim, local, pulseira e mesa) e o aviso "Agenda atualizada às HHhMM · N mudanças nas suas paradas" fica até a pessoa dispensar, também offline;
- com o guia aberto, ele confere a programação a cada 20 minutos e oferece "Atualizar agenda".

Fluxo: `hotfix/X.Y.Z` a partir de `main`, só com o JSON, `sh check.sh`, merge em `main` e de volta em `develop`. Não é preciso trocar `?v=` nem a geração. Reescrever o texto de acesso não gera aviso; só campos objetivos.
