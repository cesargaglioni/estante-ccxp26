---
name: Estante CCXP26
description: Guia de bolso em estilo capa de gibi, papel marfim, tinta ameixa e quadros com sombra seca.
colors:
  ink-plum: "#211830"
  plum-deep: "#25183b"
  plum-violet: "#312052"
  paper-ivory: "#fff7df"
  surface-cream: "#fffdf5"
  muted-plum: "#5a4c62"
  line-lilac: "#ae9db5"
  panel-lilac: "#f4eafa"
  criteria-lilac: "#e9d9f5"
  hero-pink: "#f9cfef"
  lime-yellow: "#ffe569"
  sky-blue: "#7dc9ef"
  lavender-pop: "#e9a8ff"
  coral-pop: "#fa7867"
  link-violet: "#4c267d"
  focus-violet: "#7750bb"
typography:
  display:
    fontFamily: "'Arial Black', 'Helvetica Neue', system-ui, sans-serif"
    fontSize: "clamp(3.25rem, 7.4vw, 6.3rem)"
    fontWeight: 1000
    lineHeight: 0.88
    letterSpacing: "-0.09em"
  headline:
    fontFamily: "'Arial Black', 'Helvetica Neue', system-ui, sans-serif"
    fontSize: "clamp(2rem, 5vw, 3.3rem)"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "-0.07em"
  title:
    fontFamily: "'Arial Black', 'Helvetica Neue', system-ui, sans-serif"
    fontSize: "1.6rem"
    fontWeight: 800
    lineHeight: 1.09
    letterSpacing: "-0.055em"
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 850
    letterSpacing: "0.055em"
rounded:
  none: "0"
  sm: "3px"
  md: "5px"
spacing:
  gap: "1.15rem"
  sm: ".4rem"
  md: "1rem"
  touch-min: "44px"
components:
  button:
    backgroundColor: "{colors.surface-cream}"
    textColor: "{colors.ink-plum}"
    rounded: "{rounded.none}"
    height: "44px"
    padding: ".4rem .65rem"
  button-active:
    backgroundColor: "{colors.lime-yellow}"
    textColor: "{colors.ink-plum}"
  button-hover:
    backgroundColor: "{colors.sky-blue}"
    textColor: "{colors.ink-plum}"
  card:
    backgroundColor: "{colors.surface-cream}"
    textColor: "{colors.ink-plum}"
    rounded: "{rounded.none}"
    padding: "1.1rem"
  field:
    backgroundColor: "{colors.surface-cream}"
    textColor: "{colors.ink-plum}"
    rounded: "{rounded.none}"
    padding: ".55rem .65rem"
  chip-launch:
    backgroundColor: "{colors.lime-yellow}"
    textColor: "{colors.ink-plum}"
    rounded: "{rounded.none}"
  top-bar:
    backgroundColor: "{colors.lime-yellow}"
    textColor: "{colors.ink-plum}"
    height: "64px"
---

# Design System: Estante CCXP26

## Overview

**Creative North Star: "A Capa de Gibi no Bolso"**

Um guia consultado em pé, no corredor, que veste a gramática de uma capa de gibi: papel marfim, tinta ameixa, quatro cores de impressão (amarelo, azul, coral, lavanda), quadros de contorno grosso com sombra seca e retícula de pontos. A identidade é a "Edição Gibi" sobre a base verde-papel e estante editorial anterior; a ilustração é vetorial, original e puramente decorativa, e fica separada da camada de leitura. Busca, dados, filtros e hierarquia mantêm contraste e fontes próprios.

A densidade é média e orientada à tarefa: busca primeiro, cartões escaneáveis depois. O topo é baixo para não gastar a tela do celular. A personalidade vive nos detalhes (título inclinado, tarja rotacionada, sublinhado azul sob títulos), nunca em competição com os controles.

Nenhum recurso, imagem ou fonte externa é necessário.

**Key Characteristics:**
- Papel quente e tinta ameixa, nunca branco puro nem preto puro.
- Contorno de 2–3px e sombra deslocada sem desfoque; zero raio na maioria dos controles.
- Tipografia de sistema: Arial Black em itálico apertado para voz, system-ui para leitura.
- Alvos de toque de pelo menos 44px na camada de feira.
- Funciona em telas pequenas (até 350px) e por teclado.

## Colors

Paleta de quatro tintas sobre papel: uma tinta escura, um amarelo de ação, um azul de destaque e rosas/corais de apoio.

### Primary
- **Tinta Ameixa** (#211830): texto, contornos, sombras secas e selos. Carrega toda a estrutura gráfica.
- **Amarelo Gibi** (#ffe569): barra superior, aba/seleção ativa, selo de estreia e item salvo.
- **Ameixa Profunda** (#25183b) e **Violeta Tinta** (#312052): ênfase em títulos e destaques de realce.

### Secondary
- **Azul Céu** (#7dc9ef): hover, sublinhado dos títulos de seção, borda superior de cartões de obra e mesa destacada no mapa.
- **Lavanda Pop** (#e9a8ff): borda superior de cartões de pessoa, hover de etiqueta de gênero, seleção de texto.
- **Coral Pop** (#fa7867): borda superior de cartões de lançamento.

### Neutral
- **Papel Marfim** (#fff7df): fundo da página.
- **Creme de Superfície** (#fffdf5): cartões, campos e botões.
- **Rosa Capa** (#f9cfef): quadro principal do topo.
- **Lilás de Painel** (#f4eafa) e **Lilás de Critérios** (#e9d9f5): faixa de controles e seção de critérios.
- **Ameixa Suave** (#5a4c62): texto secundário e datas.
- **Linha Lilás** (#ae9db5): divisores finos.
- **Violeta de Link** (#4c267d) e **Violeta de Foco** (#7750bb): links e anel de foco de 3px.

### Named Rules
**The Four Inks Rule.** Só amarelo, azul, coral e lavanda sobre papel e tinta. Nenhuma quinta cor de destaque.

**The Status Is Not Genre Rule.** Etiquetas de gênero são controles com contorno transparente; o status de lançamento usa o amarelo preenchido com contorno de tinta. Um nunca imita o outro.

## Typography

**Display Font:** Arial Black (com Helvetica Neue, system-ui)
**Body Font:** system-ui (com sans-serif)
**Label/Mono Font:** system-ui, sem fonte monoespaçada.

**Character:** Voz de balão de quadrinhos contra leitura neutra. O título grita em itálico apertado; o resto lê como interface comum, sem peso externo.

### Hierarchy
- **Display** (1000, clamp 3.25–6.3rem, 0.88): título do topo, itálico, entrelinha apertada, sombra amarela deslocada na ênfase.
- **Headline** (900, clamp 2–3.3rem, 1): títulos de seção, com sublinhado azul inclinado.
- **Title** (800, 1.6rem, 1.09): nome nos cartões e títulos de áreas da feira.
- **Body** (400, 1rem, 1.55): sinopses e dados; manter linhas curtas em cartões.
- **Label** (850, 0.875rem, 0.055em, caixa alta): eyebrow, etiquetas e metadados.

### Named Rules
**The Voice vs Read Rule.** Arial Black só para títulos e rótulos de marca; dados, filtros e parágrafos ficam em system-ui.

## Layout

Contêiner `.wrap` de até 1160px com margem de 3rem (1.75rem abaixo de 620px). Grade de cartões em 3 colunas, 2 abaixo de 1000px; cartões de pessoa em 2. Controles em grade de 5 colunas, recolhidas em 3 e depois 2 em telas menores, e 1 abaixo de 350px. Breakpoints observados: 1120, 1080, 1000, 960, 850, 820, 620 e 350px. Ritmo base `--gap` 1.15rem. A camada Modo Feira esconde o topo e os critérios para dar espaço a busca, agenda, mapa e lista. Respeita `prefers-reduced-motion`.

## Elevation & Depth

Sem sombras difusas. A profundidade é gráfica: contorno de tinta mais sombra seca deslocada, como quadro de gibi impresso.

### Shadow Vocabulary
- **Selo** (`box-shadow: 2px 2px 0 #211830`): botões, abas, controles da feira.
- **Cartão** (`3px 3px 0`): cartões de obra e pessoa.
- **Painel** (`4px 4px 0`): áreas da feira e topo no celular.
- **Capa** (`7px 7px 0`): quadro principal do topo.

### Named Rules
**The Dry Shadow Rule.** Sombras nunca têm desfoque; o deslocamento cresce com a hierarquia do quadro.

## Shapes

Cantos retos em quase tudo (raio 0), com contornos de 2–3px em tinta. Pequenos raios de 3–5px sobram só em resíduos da base anterior. A forma varia por inclinação, não por arredondamento: selo da marca a −5°, eyebrow a −2°, sublinhado a −1.2°. Retícula de pontos de 7px no topo, com máscara diagonal.

## Components

### Buttons
- **Shape:** reto (0), contorno 2px tinta, altura mínima 44px na feira.
- **Padrão:** creme com tinta e sombra 2px; **ativo/pressionado:** amarelo; **hover:** azul.
- **Foco:** anel violeta 3px com deslocamento 3px. Desativado: opacidade 0.55.

### Chips (Etiquetas)
- **Gênero:** transparente com contorno lilás, hover lavanda; é controle, não status.
- **Estreia/lançamento:** amarelo com contorno de tinta.

### Cards / Containers
- **Estilo:** creme, contorno 2px, sombra 3px e faixa superior de 7px que codifica o tipo (azul obra, coral lançamento, lavanda pessoa).
- **Padding:** 1.1rem.

### Inputs / Fields
- **Estilo:** creme, contorno 1px lilás-escuro, raio 0, cursor violeta; fica dentro de faixa lilás com contorno de 2px.
- **Foco:** anel violeta 3px.

### Navigation
- **Barra superior:** amarela, contorno inferior 3px, marca em itálico com selo de tinta rotacionado. **Abas:** botões de selo; ativa em amarelo. **Navegação da feira:** mesmos botões, `aria-current=page` em amarelo.

### Mapa de mesas (assinatura)
Esquema SVG da planta; mesa em foco ou selecionada vira azul com contorno de tinta de 2px.

## Do's and Don'ts

### Do:
- **Do** manter busca, país, edição brasileira e gênero como experiência primária, funcional por teclado e em 350px.
- **Do** usar tinta ameixa (#211830) para texto e contorno, em vez de preto puro.
- **Do** manter alvos de toque de 44px nos controles da feira.
- **Do** usar sombra seca com deslocamento, sem desfoque.
- **Do** tratar a estante e a arte da capa como SVG decorativo, sem conteúdo informativo.

### Don't:
- **Don't** misturar etiqueta de gênero com status de lançamento.
- **Don't** usar fonte, imagem ou recurso externo; tudo é local e funciona offline.
- **Don't** colocar decoração competindo com a busca ou aumentar a altura do topo.
- **Don't** introduzir uma quinta cor de destaque nem sombras difusas.
- **Don't** usar texto de status como único sinal: o status mantém linguagem e contraste próprios.
