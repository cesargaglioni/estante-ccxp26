# Desenvolvimento da Estante CCXP26

Use GitFlow em todo trabalho deste repositório, inclusive documentação e revisões do catálogo. Confira a branch e as alterações em andamento com `git status --short --branch` antes de editar.

- Abra `feature/<assunto>` a partir de `develop` para cada entrega. Ao concluir, integre a feature em `develop`. Registre no commit ou no PR o efeito que merece entrar nas notas de lançamento.
- Para preparar uma versão, abra `release/X.Y.Z` a partir de `develop`. Nela entram as notas, a validação e os ajustes finais da entrega. Integre a release em `main` e integre os ajustes de volta em `develop`. A tag `X.Y.Z` e a GitHub Release são criadas pelo workflow `.github/workflows/release.yml` a partir de `docs/releases/X.Y.Z.md`; não crie à mão.
- Para uma correção urgente em produção, abra `hotfix/X.Y.Z` a partir da versão em produção em `main`. Feche em `main` com a nova nota em `docs/releases/` (o workflow cria a tag) e leve a correção a `develop`. Se houver uma release aberta, incorpore a correção também nela antes de publicá-la.

Ao escolher o número da versão, escrever suas notas ou publicar o guia, consulte o [plano do histórico de versões](docs/plano-do-changelog.md).
