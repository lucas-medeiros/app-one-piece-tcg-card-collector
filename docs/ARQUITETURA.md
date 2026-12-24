# Arquitetura

Atualizado na Fase 1 (24/12/2026).

## Visão geral

```mermaid
flowchart LR
  subgraph GH["GitHub (grátis)"]
    ACT["Action diária<br/>scripts/catalog"] -->|"valida, normaliza"| JSON["JSON estático<br/>manifest · catalog · prices"]
    JSON --> PAGES["GitHub Pages"]
    APP["Build do app"] --> PAGES
  end
  TCG["tcgcsv.com<br/>(TCGplayer)"] -->|"1x por dia"| ACT
  CDN["CDN de imagens<br/>do TCGplayer"]

  subgraph DEV["Aparelho"]
    SW["Service worker<br/>app e imagens"]
    SRC["CatalogSource<br/>(adaptador)"] --> SYNC["sync.ts"] --> DB1[("IndexedDB<br/>conves-catalogo")]
    DB2[("IndexedDB<br/>conves-colecao")]
    DB1 --> UI["Interface React"]
    DB2 <--> UI
    UI <--> FILES["CSV / JSON"]
  end
  PAGES --> SW --> UI
  PAGES --> SRC
  CDN --> SW
```

Não há servidor, conta nem chave de API.

## Stack

| Parte | Escolha |
|---|---|
| Interface | React 19, TypeScript, Vite, React Router (rotas com `#`, que o GitHub Pages exige) |
| Dados locais | IndexedDB com Dexie |
| Grade | TanStack Virtual: só as linhas visíveis existem na página |
| Offline | vite-plugin-pwa (Workbox); até 4.000 imagens em cache |
| Testes e lint | Vitest, fake-indexeddb, oxlint |
| Publicação | GitHub Actions e GitHub Pages |

## Pastas

| Pasta | Conteúdo |
|---|---|
| `src/domain` | Regras puras, sem React nem banco: tipos, progresso, filtros, CSV, backup, valores |
| `src/data` | Bancos, adaptador do catálogo, sincronização, repositório da coleção |
| `src/pages`, `src/ui` | Telas e componentes |
| `scripts/catalog` | Download e normalização do catálogo; roda na Action, nunca no app |
| `src/test` | Testes e a amostra **fictícia** |

## Modelo de dados

**Catálogo** (`conves-catalogo`), substituído por inteiro a cada atualização:

- `CardSet`: código, nome, tipo, lançamento, idioma e `ownPrefixes`, que define o set básico.
- `Card`: atributos de jogo, um por código.
- `Printing`: cada impressão, com variante, raridade, acabamentos e imagem. O `id` é `tcg:<id do produto no TCGplayer>`, porque o código da carta não distingue variantes.
- `PriceFile`: preço de mercado em USD, por impressão e acabamento, com fonte e data.

**Coleção** (`conves-colecao`), só do usuário:

- `CollectionItem`: um lote, com quantidade, idioma, acabamento, condição, graduação, preço pago, data, local e observação. Leva um `snapshot` com código, nome, variante e set, e por isso continua legível se a impressão sumir do catálogo.
- `Settings`: tema, moeda, câmbio, cópias para guardar.

## Decisões

- **Dois bancos separados.** A atualização do catálogo não tem acesso ao banco da coleção.
- **Fonte: TCGCSV.** Era a mais completa das avaliadas, autoriza o uso e não exige chave. Bloqueia chamadas do navegador, e por isso o download acontece na Action.
- **Trocar de fonte.** No app, basta outra implementação de `CatalogSource`. Se só a origem mudar, basta outro script que gere os mesmos JSON.
- **Set básico.** Em boosters, um de cada código com o prefixo do set; SPs e reimpressões de outros sets contam só no master. Em decks e premium boosters, todo código conta. DON!! não tem código e só conta no master.
- **Acabamento é campo do lote.** Cerca de 90 impressões existem em normal e foil. Separá-las em duas deixaria os `id` instáveis, porque a fonte só informa o acabamento quando há preço. No master, ter um dos dois basta.
- **Toque rápido só mexe no lote simples.** Um lote com qualquer detalhe só muda pela ficha da carta.
- **Backup é tudo ou nada; CSV aproveita as linhas boas** e lista as ruins.
- **Correções manuais.** `scripts/catalog/corrections.json` conserta erros da fonte em atributos que afetam filtros e decks.

## Limites conhecidos

- Catálogo e preços só da versão em inglês, sem preço por condição.
- Algumas cartas não têm imagem na fonte, e outras trazem a marca "SAMPLE".
- A fonte tem erros pontuais de digitação. Para corrigir um, edite `corrections.json`.
