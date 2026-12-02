# Estante CCXP26
Site estático. `dist/catalog.json` é a base exibida. Contagem de créditos não é de obras únicas: coautores e variantes são preservados. Preços são de loja ou catálogo salvo identificação expressa em contrário. A presença do artista não implica que suas obras sejam vendidas ou lançadas no evento.
Pesquisas combinam perfis oficiais da CCXP, catálogos editoriais, páginas dos autores e anúncios datados. Sem data ou edição local verificada, a informação fica em aberto. O painel de artistas preserva o cadastro integral e marca quem ainda está sem biblioteca.
Validação: `sh check.sh`.
Gêneros: `genres` é um array de categorias editoriais por crédito; vazio ou ausente significa “Sem classificação”. `genreSource` é uma fonte específica opcional. Ao enriquecer o catálogo, conservar as classificações existentes e deixar vazio quando a sinopse ou a classificação não estiverem disponíveis. O CSV exporta os gêneros; gênero não é formato nem status de publicação.

## Modo Feira
Acesse a busca pelo fragmento `#busca-feira`, a agenda por `#agenda`, uma mesa por `#mapa=N08` e a lista pessoal por `#paradas`. Os favoritos residem apenas no navegador. A cópia offline se prepara sozinha depois do primeiro carregamento completo com rede (cerca de 1,5 s depois do evento `load`, em segundo plano) e se renova quando tem mais de seis horas ou é de outra geração. Com economia de dados ligada (`navigator.connection.saveData`) ou depois de uma falha, o guia pergunta antes pelo aviso do Modo Feira. A cópia guarda somente os recursos estáticos do próprio site, inclusive o manifesto e os ícones; o roteiro em texto oferece uma segunda opção. O botão de Minhas paradas vira “Atualizar cópia agora” quando já há cópia.

O guia pode ser instalado na tela inicial (`manifest.webmanifest`, ícones 192/512 e `apple-touch-icon.png`); aberto pelo ícone, começa em `#hoje`. Depois da primeira parada salva, aparece uma única dica de instalação: no Android pelo `beforeinstallprompt`, no iPhone com o caminho Compartilhar → Adicionar à Tela de Início.

No celular, o Modo Feira usa um cabeçalho de 48 px com o nome da tela; a busca, enquanto há texto, mostra os resultados agrupados logo abaixo do campo (mesas, artistas, obras e sessões da agenda); e uma mesa escolhida no mapa abre uma ficha por cima do esquema, que fecha pelo botão, por Esc ou arrastando para baixo. Fontes, locais de obra e regras de sessões estão em `dist/feira.json`; não inferir venda pelo número da mesa do artista. Coordenadas do esquema seguem a planta oficial (p. 10); números da planta geral são outra referência.

## Rota pelos corredores
`#rota` combina a seleção de mesas com a partida (entrada ou uma mesa) e mostra a sequência no mesmo mapa. O planejamento usa uma malha esquemática de corredores baseada na planta, com minimização exata para até 12 paradas e uma aproximação para listas maiores. Não calcula distâncias em metros, acessibilidade física, multidões ou horário real. Preferências, rota, valores pagos e favoritos ficam no navegador. Alertas na lista pessoal se baseiam em horários publicados e instruções de acesso da sessão; eventos sem horário não geram conflitos inventados.

## Obra, edição e lançamento
Os campos de `editions` em `dist/feira.json` separam a origem da obra, o tipo da edição, a situação da publicação e o que há de novo. Nunca inferimos origem pelo país do artista; um crédito brasileiro em publicação internacional não transforma a edição em HQ nacional. Pré-venda da edição e lançamento na feira são campos independentes. A ausência de evidência de uma edição não significa ineditismo.

Cada nota de edição e cada local anunciado em `feira.json` traz um `editionId`. Em sessões, acrescente esse campo quando houver vínculo comprovado com uma edição do catálogo. Para reunir grafias de uma mesma edição, registre a equivalência em `edition-model.js` e conserve o identificador já publicado. Os créditos individuais continuam disponíveis na aba Obras e no CSV.

## Instagram
`instagram` em `dist/feira.json` guarda o @ e a fonte pública por nome exato da ficha. O pareamento em lote exige correspondência do nome e da mesa no guia; contas de coletivos, editoras ou projetos não são tratadas como contas individuais. Em caso de dúvida, deixar o link em branco. A ausência de @ indica só que não houve confirmação.

## Histórico de versões

O rodapé abre [o histórico do guia](dist/changelog.html). Para preparar uma versão, crie `docs/releases/X.Y.Z.md` seguindo o [modelo de nota](docs/plano-do-changelog.md#modelo-de-nota). Escreva a mudança do ponto de vista de quem visita a feira e indique qualquer ação necessária para atualizar a cópia offline.

Rode `node changelog.mjs` na raiz e inclua o HTML gerado na entrega. `node changelog.mjs --check` confere se o arquivo distribuído corresponde às notas e à geração offline atual. A suíte em `qa/` também executa essa conferência.

Ao publicar pelo [GitFlow](AGENTS.md), use o Markdown da versão como corpo da GitHub Release correspondente. Confira se o link permanente abre no site publicado antes de anunciar a entrega.

## Verificação antes de publicar

Rode `sh check.sh` na raiz antes de publicar qualquer mudança, inclusive uma correção só de dados em `catalog.json` ou `feira.json`. O script confere a sintaxe de `dist/*.js`, roda `validate.mjs` e todos os `test-*.mjs` da raiz, instala as dependências de `qa/` e roda as jornadas. A suíte inclui dados guardados em versões anteriores e o carregamento do guia offline. O CI usa o mesmo comando. A publicação estática usa somente `dist/`.

## Publicação na Vercel

O `vercel.json` define o projeto sem framework: o build é `sh check.sh` e a saída é `dist/`. Se a verificação falhar, a Vercel não publica. A página, o service worker e os JSON saem com `Cache-Control: no-cache` e são revalidados a cada acesso; os demais arquivos ficam um dia no navegador, por isso uma release precisa trocar o `?v=` em `index.html`. Não ative `cleanUrls` nem `trailingSlash`: o service worker recusa respostas redirecionadas. Para conferir sem conta, rode `npx vercel build` e depois `node qa/vercel-output.mjs`, como o CI faz.

Favoritos, lista pessoal e cópia offline ficam guardados por origem. Trocar o endereço público, inclusive de domínio `*.vercel.app` para um domínio próprio, faz o visitante recomeçar do zero. Escolha o endereço definitivo antes de divulgar o guia e não o troque durante a feira.

Ao lançar uma geração do guia offline, atualize o marcador de geração e os endereços dos arquivos em `index.html`, a geração e o inventário em `offline-model.js` e a importação desse modelo em `feira-sw.js`. Valide o preparo da cópia pelo botão de Minhas paradas em localhost e recarregue a página sem rede.

Em uma revisão parcial, preserve a data-base do catálogo e registre a data e o escopo da revisão. Para lançar um selo de estreia, atribua a fonte que identifica a edição e seu lançamento na CCXP. Descreva apresentação, venda e retirada separadamente quando houver anúncio específico. Nos eventos com pulseira, registre a condição para obtê-la e o local da atividade na ordem em que o visitante precisa agir.
