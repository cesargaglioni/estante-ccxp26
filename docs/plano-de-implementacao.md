# Plano de implementação da revisão de arquitetura

Base examinada em 1 de dezembro de 2026, commit `1beeeb9`. As 15 jornadas existentes passam nessa base. A revisão também reproduziu quatro casos que elas ainda deixam escapar. O objetivo é corrigi-los mantendo a publicação estática de `dist/`, os links já compartilhados e os dados pessoais guardados no navegador.

## Sequência de entrega

| Ordem | Entrega | Dependência |
| --- | --- | --- |
| 1 | Recuperar as paradas sob falha parcial | Pode começar com os identificadores atuais. |
| 2 | Resolver a identidade das edições | O índice pode ser desenvolvido em paralelo. Integrá-lo à leitura e às mutações de paradas depois da primeira entrega. |
| 3 | Unificar os códigos de mesa | Independente das duas anteriores. A jornada de importação verifica a integração com paradas. |
| 4 | Recuperar a cópia offline sob falha de rede ou do servidor | A política do worker pode ser desenvolvida em paralelo. Fechar o inventário e a versão distribuída depois de conhecer todos os arquivos finais. |

Em cada entrega, acrescentar primeiro o caso reproduzido à suíte correspondente. Revisar cada mudança separadamente e executar a verificação conjunta antes da publicação.

## 1. Recuperar Minhas paradas

**Decisão confirmada.** Uma [parada fora do guia atual](../GLOSSARY.md) permanece visível e removível, com aviso na lista e no TXT. Excluir suas mesas da importação automática e seus horários dos alertas. Uma rota que o visitante já traçou e uma compra que registrou continuam sob seu controle.

Concentrar a resolução da parada em uma função testável que receba a cópia salva, os dados carregados e a disponibilidade das fontes. A lista, o TXT, o mapa, a importação da rota e os alertas passam a consumir o mesmo resultado. O carregamento em [app.js](../dist/app.js) informa a disponibilidade. A leitura e a gravação atuais ficam em [fair-ui.js](../dist/fair-ui.js), e os alertas e a importação em [pocket-ui.js](../dist/pocket-ui.js).

| Situação | Comportamento proposto |
| --- | --- |
| A fonte necessária falhou, ainda está carregando ou só existe uma cópia antiga | Usar a última informação confirmada guardada no aparelho, inclusive finalidade, fontes, preço de referência e mesas. Preservar o último estado conhecido da parada. |
| Atualização completa, item presente | Atualizar a cópia pessoal com os dados correntes. Se a editora retirou um preço ou local, a retirada também vale nas visitas seguintes. |
| Atualização completa, item inteiro ausente | Guardar a última descrição como referência, marcar a ausência e retirar o item dos usos automáticos e dos destaques de mesas ativas. Se reaparecer com identidade confirmada, reativá-lo. |

Adicionar os campos necessários de forma compatível com os registros v8. Persistir uma revisão confirmada uma única vez, mantendo a seleção do visitante. Se a escrita falhar, a visita atual ainda funciona em memória. Uma recarga parcial jamais deve substituir uma cópia completa por campos vazios nem reativar uma parada anteriormente retirada.

**Aceite.** Salvar *A Revolução Felino-Brasileira*, reabrir com falha apenas em `feira.json` e conferir na lista e no TXT a apresentação em N39-40, J06 como mesa da coautora e o preço de referência de R$ 49,90 com fonte. Somente N39-40 entra na rota dessa obra. Simular depois uma correção, a retirada integral e outra carga parcial. Para uma sessão retirada, conferir a ausência de alerta de conflito ou pulseira. Uma parada continua removível em cada estado.

## 2. Dar uma identidade estável a cada edição

Montar um índice em memória a partir dos créditos de `catalog.json`. Um identificador público existente continua válido. Quando duas grafias identificam a mesma edição, registrar a equivalência explicitamente e escolher um identificador estável mesmo que a ordem dos créditos mude. O índice deve funcionar se `feira.json` falhar. Manter o crédito individual como unidade da aba Obras e do CSV.

Fazer busca, links compartilhados, estrelas e leitura das compras consultar o mesmo índice. Hoje o agrupamento está em [app.js](../dist/app.js), a chave pública em [fair-model.js](../dist/fair-model.js) e o compartilhamento em [pocket-ui.js](../dist/pocket-ui.js). Ajustar também a atribuição de notas em [edition-model.js](../dist/edition-model.js) e as ligações de locais e sessões a edições em [feira.json](../dist/feira.json). Sessões podem legitimamente existir sem obra correspondente no catálogo.

- **Compatibilidade pessoal.** Ler as chaves antigas em favoritos e compras. Uma estrela das duas grafias aparece uma vez e pode ser removida por qualquer delas. Preservar compra sem valor, valor zero e centavos informados. Se dois IDs guardam compras, conservar os registros e os valores individuais ao exibi-los. A equivalência bibliográfica, por si só, não autoriza somar os dois valores em um novo lançamento nem descartar um deles. Duas recargas devem produzir o mesmo saldo e a mesma lista.
- **Conferência editorial.** No catálogo atual há três títulos literais ligados a mais de um ID. Dois, *Labirinto* e *MSP 90*, têm notas indexadas pelo título. Conferir a fonte de cada nota e atribuí-la à edição sustentada pela evidência. Enquanto a associação estiver em aberto, manter o crédito e omitir nessa ficha a nota ambígua. Validar que cada equivalência tem um único destino e que cada nota publicada identifica sua edição.
- **Aceite.** Os dois links antigos da antologia *Braba* da Mino abrem a ficha com Rafael Grampá e Wagner Willian. Busca e Minhas paradas exibem ambos. O CSV conserva as duas linhas individuais, e o cadastro de *Braba* com outra indicação de editora continua independente. Inverter a ordem dos créditos não muda o link. Reabrir os dados v8 de *Metal Hero* conserva os R$ 45,90 pagos.

## 3. Unificar a interpretação das mesas

Colocar a validação da fileira, dos extremos e de cada posição física em [fair-model.js](../dist/fair-model.js), que já contém a planta. Busca por código, campo do mapa, links e rota devem consultá-la. [pocket-model.js](../dist/pocket-model.js) continua responsável por agrupar visitas que se sobrepõem, restaurar a seleção antiga e otimizar o percurso. A busca livre por artista e título continua disponível.

| Entrada | Aceite pela interface do guia |
| --- | --- |
| ` N8 ` | Encontrar N08 na busca, no mapa e na inclusão na rota. |
| `M09-10`, `M09-M10`, `N39–40` | Reconhecer as duas posições do intervalo. Uma faixa selecionada vale uma visita. Partir de M10 dispensa a visita M09-10. |
| `M09-N10`, `C07-10`, `C00`, `N40-01` | Rejeitar o código inteiro. O mapa não oferece adicionar o valor inválido. O formulário mantém a última localização válida e a tentativa não altera a rota. Um link inválido aberto diretamente exibe a mensagem sem destacar outra mesa como resultado. |

Verificar no mapa, na busca e na rota pelo menos um caso válido e um inválido com o mesmo texto. Cobrir a matriz completa no modelo. Restaurar duas mesas individuais adjacentes da versão anterior como foram escolhidas. Mesclar visitas por sobreposição quando o visitante de fato selecionou a faixa.

## 4. Definir quando servir a cópia offline

Centralizar em uma lógica compartilhada pelo [worker](../dist/feira-sw.js) e pela [tela de paradas](../dist/fair-ui.js) o reconhecimento de uma cópia completa, sua geração e a data de preparo. A consulta de disponibilidade deve funcionar sem iniciar um download. O botão continua sendo o ponto de ativação. No inventário, associar cada recurso à sua finalidade para validar HTML e JSON sem depender da posição na lista.

- **Leitura.** Para navegação do guia e arquivos conhecidos do mesmo escopo, tentar a rede primeiro. Em falha de conexão ou HTTP 500, 502, 503 ou 504, procurar uma cópia completa que contenha a URL solicitada. Preservar a query dos arquivos. Sem entrada correspondente, devolver a resposta ou o erro original. Redirecionamentos, 4xx e links externos seguem o comportamento da rede.
- **Gravação.** Reaproveitar o preparo concorrente existente. Validar todos os downloads, escrever os arquivos em uma nova cópia, gravar o índice por último e só então descartar a anterior. Reconhecer a cópia legada `feira4` e a geração `v9-<timestamp>`. Escolher geração e data numericamente ao introduzir a próxima versão.
- **Interação com paradas.** Identificar quando uma resposta de dados foi servida da cópia offline. Uma combinação de catálogo novo com feira recuperada de uma geração antiga permite consulta, mas não confirma uma retirada nem substitui uma revisão pessoal mais recente.
- **Aceite.** Com cópia pronta, abrir o guia e carregar seus dados após 503 e após perda de conexão. Repetir sem cópia e com uma entrada ausente. Interromper um download e uma gravação durante o preparo, disparar dois pedidos simultâneos e abrir a cópia anterior. Quando a rede voltar, a resposta atual deve prevalecer.

## Verificação e publicação

1. Ampliar [as jornadas existentes](../qa/journeys.test.mjs) e usar [a fixture v8](../qa/saved-v8.json) para as três chaves de paradas, compras e rota. Acrescentar cenários de leitura repetida, atualização completa e falha parcial. Usar fixtures isoladas para simular correções e retiradas.
2. Rodar `node validate.mjs`, `node test-editions.mjs`, `node test-fair.mjs`, `node test-pocket.mjs` e `node test-ig.mjs`. Rodar `npm ci --prefix qa` e `npm test --prefix qa`, que cobre as jornadas e [o teste offline](../test-offline.mjs). Trocar a contagem fixa de arquivos e a busca por chamadas literais a `readJSON` por verificações dos recursos que a página distribuída realmente carrega.
3. Servir `dist/` em localhost e testar em navegador real o botão de preparo, a ativação do worker, a recarga sem rede e a navegação numa segunda aba. Repetir a atualização com uma cópia da versão anterior. Confirmar também a busca por mesa e a importação de uma parada na tela estreita.
4. Fechar a versão dos recursos em `index.html`, nos endereços de dados e no inventário da cópia offline. Validar todos a partir do mesmo diretório estático que será publicado. Os quatro critérios de aceite e a leitura dos dados antigos definem a conclusão da implementação.

O [plano do histórico de versões](plano-do-changelog.md) descreve como documentar essas entregas, numerar a versão pública e publicar suas notas pelo GitFlow.
