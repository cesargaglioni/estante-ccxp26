# Changelog

Registro das mudanças da Estante CCXP26, da mais recente para a mais antiga. Datas no formato AAAA-MM-DD.

## 2026-12-02

### Corrigido
- Atribuição de *Romaria* corrigida conforme a editora JBC (`dist/catalog.json`).

### Melhorado
- Busca, agenda e planejamento de visitas à CCXP26 (`app.js`, `fair-ui.js`, `pocket-model.js`, `edition-model.js`).
- Dados do guia da feira ampliados em `dist/feira.json`.
- README com a seção "Verificação antes de publicar": comandos de validação e testes, e regras para registrar revisões parciais, selos de estreia e eventos com pulseira.

## 2026-12-01

### Adicionado
- **Modo offline**: novo modelo de cache (`offline-model.js`) para consultar o guia quando a rede falha.
- **Paradas salvas** (`saved-stops.js`): as seleções do visitante se mantêm entre sessões.
  - Paradas cujo item saiu de uma atualização completa do guia ficam marcadas como "fora do guia atual", disponíveis para consulta, mas sem mesa, horário ou alertas automáticos.
- `GLOSSARY.md` com os termos do planejamento da visita.
- `docs/plano-de-implementacao.md` com a revisão de arquitetura e a sequência de entregas.
- Testes de jornada (`qa/`) cobrindo migração de dados salvos e carregamento offline; novos `test-stops.mjs` e `test-offline.mjs`.

### Melhorado
- Validação de códigos de mesa e tratamento de entradas inesperadas no modelo da feira.
- Experiência da lista pessoal (`pocket-model.js`, `pocket-ui.js`).
- Assets do `index.html` com versionamento atualizado.

### Dados
- Pareamento em lote de perfis do Instagram em `dist/feira.json`, com testes (`test-ig.mjs`) e regras no README.
- Novas regras de classificação de edições (origem, tipo, publicação e novidades) em `edition-model.js`.
- Estilos e ajustes de interface em `style.css`.
