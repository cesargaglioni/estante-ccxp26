# Plano de auditoria editorial da Estante CCXP26

Conferir o título de cada edição exibida pelo app, quem fez o quê nela e a qual oferta corresponde cada preço publicado. O resultado será uma planilha de apuração por campo, uma lista de correções com evidência e um balanço de cobertura. Três checagens iniciais, realizadas em 1º de dezembro de 2026, já indicam o que merece atenção.

## Universo da auditoria

| Unidade | Ponto de partida em 1º de dezembro | O que conferir |
| --- | --- | --- |
| Ficha de edição | 789 identificadores no índice do app | Título, subtítulo, volume e edição. Reconciliar homônimos, variantes e grafias diferentes. |
| Crédito cadastrado | 864 relações entre perfil e obra, em 292 dos 404 perfis. Há 63 fichas com múltiplas linhas | Conferir cada relação e comparar, no sentido inverso, a equipe da fonte com os nomes e funções que o leitor encontra no app. |
| Preço publicado | 85 linhas com preço no catálogo, correspondentes a 78 fichas. Outras 3 têm preço apenas nos locais do guia. Total de 81 fichas com informação e 708 sem valor nesses campos | Conferir cada oferta, inclusive gratuidade. Uma ficha pode reunir vários formatos, vendedores ou preços. |
| Menções fora da ficha | 88 notas de edição, 42 registros de local, 40 itens da agenda, 20 indicações de leitura, 3 roteiros e 7 cartões de encomendas | Ler também o texto livre. Vincular cada menção à ficha correspondente ou registrar a obra que só aparece ali. Contabilizar preços de serviços à parte. |

Para reproduzir a contagem, extrair uma linha por `people[].works[]` com o nome do perfil. Agrupar essas linhas com `Editions.index(linhas, feira).select(linhas)`, o mesmo índice usado pelo app. Contar uma ficha com preço quando houver valor no crédito agrupado ou em algum dos seus locais. Arquivar a versão dos dois JSONs e do índice usada em cada rodada. Os números acima descrevem o cadastro local. A identificação bibliográfica pode mudar com a apuração. [Catálogo](../dist/catalog.json) · [Guia da feira](../dist/feira.json) · [Índice de edições](../dist/edition-model.js)

## Como cruzar fontes

| Campo | Primeira evidência | Cruzamento e decisão |
| --- | --- | --- |
| Título e edição | Folha de rosto, expediente ou ficha da editora que identifique o exemplar | Cruzar com catálogo bibliográfico, portfólio do criador ou documentação contemporânea do lançamento. Usar ISBN quando houver. Para zines, edições digitais e variantes sem ISBN próprio, comparar capa, autoria, selo, ano, número, idioma e formato. Registrar título original ou alternativo e conservar a grafia publicada na edição em questão. |
| Autoria e créditos | Expediente da edição, sumário por história ou ficha técnica do projeto | Comparar com declaração do participante, portfólio ou entrevista de apuração própria. Conferir grafia e pseudônimo, obra original, adaptação, roteiro, desenho, arte-final, cor, letras, tradução, capa e organização conforme o exemplar. Em coletâneas, indicar a história ou a capa a que o crédito se refere. Registrar colaboradores mesmo quando não têm perfil de expositor. A presença na feira exige evidência própria. |
| Preço e condições | Página do produto no canal citado, tabela datada do expositor ou anúncio específico da mesa/estande | Identificar edição e formato em outra fonte. Para confirmar o valor, abrir a oferta e anotar vendedor, moeda, canal, data, disponibilidade e condição, como pré-venda, desconto, combo ou recompensa. Outra loja documenta sua própria oferta. Para atribuir um valor à CCXP, buscar anúncio explícito do vendedor ou registro datado do preço no local. |

Registrar quem produziu a informação original. Uma loja que copiou a sinopse e três portais que republicaram o mesmo release contam como uma origem para aquela afirmação. Quando só houver uma fonte direta, identificá-la como **fonte única**. Se houver divergência, preservar as duas versões, conferir edição e data e buscar uma terceira evidência capaz de decidir o ponto. Para independentes com documentação escassa, a melhor próxima evidência pode ser uma foto do expediente ou da tabela da mesa.

## Três casos já consultados

- **Título — Minski.** O app traz *Minski: Rolê no shopping*. Tanto a loja de Talessak quanto a Livraria da Vila, que recebeu uma sessão em 2018, registram *Um rolê no shopping*. Há evidência para repor o artigo “Um”. A loja também exibe os R$ 20,00 que o cadastro atribui a esse canal. Na correção, testar o link gerado pela grafia antiga. [Loja de Talessak](https://loja.talessak.com/minski-um-role-no-shopping) · [Registro da Livraria da Vila](https://blog.livrariadavila.com.br/event/minski-um-role-no-shopping/)
- **Créditos — Torto arado, vol. 1.** As notas dos dois perfis citam Rafael Calça no roteiro e Bennê Oliveira na arte. A ficha da Todavia e a entrevista de Bennê à Rádio UFMG sustentam as duas funções e identificam Itamar Vieira Junior como autor do romance adaptado. A Todavia também credita a capa a Elisa v. Randow. Incluir a obra original na conferência da ficha e buscar o expediente para cruzar o crédito de capa. A editora discrimina R$ 179,90 pelo impresso e R$ 124,90 pelo e-book. O valor do app corresponde ao impresso e pode receber esse rótulo. [Ficha da Todavia](https://todavialivros.com.br/livros/torto-arado-romance-em-quadrinhos-vol-1) · [Entrevista à Rádio UFMG](https://www.ufmg.br/comunicacao/radio-ufmg-educativa/publicacoes/noticias-externas/da-prosa-aos-tracos-benne-oliveira-detalha-a-adaptacao-de-torto-arado-em-quadrinhos/)
- **Preço — Astronauta, Integral vol. 2.** A Panini exibe R$ 169,90 na pré-venda, como informa o app. A Martins Fontes Paulista lista R$ 159,90 e sinaliza produto esgotado. Manter a referência identificada como pré-venda da Panini. O valor do estande segue em aberto. [Pré-venda da Panini](https://panini.com.br/astronauta-integral-vol-2) · [Ficha da Martins Fontes Paulista](https://www.martinsfontespaulista.com.br/astronauta---integral-vol--2-1225853/p)

## Ordem de execução

1. **Abrir o inventário.** Congelar a base e criar uma linha de apuração por título, por pessoa e função, e por oferta. Conservar o texto atual, o ID público e onde aparece. Nos dois arquivos, a base está datada de 1º/12 e a revisão parcial aparece como 2/12. Conferir essa cronologia e registrar a data efetiva de cada consulta. Ler notas e recomendações à procura de colaboradores e preços fora dos campos dedicados.
2. **Revisar primeiro o que afeta a visita.** Começar pelos lançamentos, variantes, destaques e pelas 81 fichas com preço. Só uma das 85 linhas precificadas de `catalog.json` preenche `priceSource`. Abrir também `url` para verificar se a página da obra documenta o valor. Conferir as ofertas de `feira.locations` individualmente. Rever os preços de feira e as promoções de duração limitada antes da publicação e quando mudar a tabela do expositor.
3. **Reconciliar títulos e equipes.** Priorizar as 63 fichas com múltiplos créditos, antologias e adaptações. Usar *Labirinto* para testar homônimos e *Braba* para testar grafias, organização e participação em histórias. O app reconhece automaticamente a função em 38 das 864 linhas. Há créditos escritos em prosa nas demais, que precisam ser lidos. Seguir por editora ou artista até percorrer o restante da base, inclusive fichas com um único nome e campos de preço vazios.
4. **Decidir e corrigir por lote.** Quem apura registra a evidência. Quem revisa reabre as fontes de cada alteração de autoria, união de edições, preço de feira ou divergência. Aplicar a decisão em todas as ocorrências e guardar o antes e o depois. Para preços sem sustentação, retirar o valor da exibição ou datá-lo como referência histórica quando houver registro daquela oferta. Para autoria em aberto, usar a função mais específica que a fonte sustente.

### Registro de cada checagem

| Informação | O que registrar |
| --- | --- |
| Identificação | ID da edição, perfil, história ou variante quando aplicável, arquivo/campo e superfície do app. Para menção sem ficha, guardar a chave local. |
| Comparação | Texto exibido, valor ou crédito apurado, fontes A e B com origem, URL direta, trecho ou página, data de publicação e data de consulta. Guardar captura datada para ofertas e posts voláteis. |
| Decisão | Classificar o campo como “a conferir”, “confirmado por cruzamento”, “fonte única”, “divergente” ou “sem evidência localizada”. Para campo vazio, distinguir ausência de oferta localizada de gratuidade expressamente anunciada. |
| Acompanhamento | Correção proposta, justificativa, quem apurou e revisou, data, situação da correção e próxima ação para pendências. |

## Critério de encerramento

Entregar os totais de **fichas examinadas / 789**, **créditos cadastrados examinados / 864** e **fichas com preço examinadas / 81**. Acrescentar a quantidade de ofertas individuais, créditos omitidos encontrados e menções exclusivas da agenda ou curadoria. Conciliar entradas novas, fusões e desdobramentos com os totais iniciais. A cobertura chega a 100% quando cada item tem uma decisão registrada, inclusive os inconclusivos. Informar à parte quantos foram confirmados por cruzamento, quantos têm fonte única e o que ainda depende de apuração.

Depois das correções, conferir o resultado em Obras, Artistas, busca, ficha compartilhada, CSV, Minhas paradas, roteiro em TXT e cópia offline. O leitor precisa ver o título corrigido, a função da pessoa e o contexto do preço em cada superfície que publica esses dados. O CSV conserva uma linha por crédito. Como título e editora participam do ID público, testar o link anterior e uma parada já salva após renomear a edição, inclusive a preservação do valor pago pelo visitante. Usar `node validate.mjs`, `node test-editions.mjs`, `node test-fair.mjs`, `node test-stops.mjs`, `node test-pocket.mjs` e `npm test --prefix qa` para conferir a integração. Datar cada revisão pelo lote efetivamente examinado. [Orientações do projeto](../README.md) · [Jornadas do app](../qa/journeys.test.mjs)
