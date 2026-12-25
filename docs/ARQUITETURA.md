# Arquitetura

Atualizado com a divisão do preço do box entre as cartas (25/12/2026).

## Visão geral

```mermaid
flowchart LR
  subgraph GH["GitHub (grátis)"]
    ACT["Action diária<br/>scripts/catalog"] -->|"valida, normaliza"| JSON["JSON estático<br/>manifest (com câmbio) · catalog<br/>prices · history"]
    JSON --> PAGES["GitHub Pages"]
    APP["Build do app"] --> PAGES
  end
  TCG["tcgcsv.com<br/>(preços do dia e arquivos passados)"] -->|"1x por dia"| ACT
  BCB["Banco Central<br/>(dólar PTAX)"] -->|"1x por dia"| ACT
  CDN["CDN de imagens<br/>do TCGplayer"]

  subgraph DEV["Aparelho"]
    SW["Service worker<br/>app, imagens e leitor OCR"]
    SRC["CatalogSource<br/>(adaptador)"] --> SYNC["sync.ts"] --> DB1[("IndexedDB<br/>conves-catalogo")]
    DB2[("IndexedDB<br/>conves-colecao")]
    VAL["domain/value.ts<br/>(preço, lucro, variações)"]
    REG["domain/regulation.ts<br/>(banidas, pares, blocos)"] --> DECK["domain/deck.ts<br/>(regras, números, o que falta)"]
    DB1 --> UI["Interface React"]
    DB1 --> DECK
    DB2 --> DECK --> UI
    VAL -->|"preços"| DECK
    VAL -->|"preços"| TRADE["domain/trade.ts<br/>(dou x recebo)"] --> UI
    DB2 --> TRADE
    TRADE -->|"troca feita"| DB2
    DB2 <-->|"vender, desfazer"| SALES["domain/sales.ts<br/>(lucro realizado)"] --> UI
    VAL -->|"preços"| SETC["domain/completion.ts<br/>(custo do que falta no set)"] --> UI
    DB1 --> SETC
    DB2 --> SETC
    DB2 <-->|"abrir selado, anotar cartas"| OPEN["domain/openings.ts<br/>(custo x cartas que saíram,<br/>divisão do preço)"] --> UI
    VAL -->|"preços"| OPEN
    SCAN -->|"fila da abertura"| OPEN
    DB2 --> MATCH["domain/matches.ts<br/>(taxa de vitória)"] --> UI
    DB1 --> VAL
    DB2 --> VAL --> UI
    VAL -->|"retrato diário"| DB2
    DB2 <--> UI
    CAM["Câmera ou foto"] --> SCAN["src/scan<br/>acha a linha do código, OCR,<br/>concordância entre quadros"]
    DB1 -->|"códigos que existem"| SCAN -->|"fila para conferir"| UI
    UI <--> FILES["CSV / JSON<br/>lista de deck em texto"]
    UI --> SHARE["ui/shareImage.ts<br/>(imagem em canvas)"] --> OUT["Compartilhar do celular<br/>ou download"]
    SW -->|"imagens das cartas"| SHARE
  end
  DB2 <--> CLOUD["data/cloudSync.ts<br/>(junção em domain/merge.ts)"]
  CLOUD <-->|"opcional, token do usuário<br/>api.github.com"| PRIV[("Repositório privado<br/>do usuário: conves.json")]
  PRIV <--> OTHER["Outro aparelho"]
  PAGES --> SW --> UI
  PAGES --> SRC
  CDN --> SW
```

Não há servidor, conta nem chave de API. A sincronização, opcional, usa um token que o próprio usuário cria e que nunca sai do aparelho dele, a não ser para o GitHub.

## Stack

| Parte | Escolha |
|---|---|
| Interface | React 19, TypeScript, Vite, React Router (rotas com `#`, que o GitHub Pages exige) |
| Dados locais | IndexedDB com Dexie |
| Grade | TanStack Virtual: só as linhas visíveis existem na página |
| Offline | vite-plugin-pwa (Workbox); até 4.000 imagens em cache |
| Scanner | `getUserMedia` e Tesseract (tesseract.js, WebAssembly), servidos pelo próprio site e baixados só ao abrir o scanner |
| Sincronização | API REST do GitHub, chamada direto do navegador, sem biblioteca |
| Gráficos | SVG e CSS próprios (`LineChart.tsx`, `DeckCharts.tsx`), sem biblioteca |
| Histórico na geração | 7zip-bin, para abrir os arquivos diários do TCGCSV |
| Testes e lint | Vitest, fake-indexeddb, oxlint |
| Publicação | GitHub Actions e GitHub Pages |

## Pastas

| Pasta | Conteúdo |
|---|---|
| `src/domain` | Regras puras, sem React nem banco: tipos, progresso, filtros, valor, pastas, decks, CSV, backup |
| `src/data` | Bancos, adaptador do catálogo, sincronização, repositório da coleção |
| `src/scan` | Câmera, moldura, busca da linha do código, OCR e correção do texto |
| `src/pages`, `src/ui` | Telas e componentes |
| `scripts/catalog` | Download e normalização do catálogo; roda na Action, nunca no app |
| `src/test` | Testes e a amostra **fictícia** |

## Modelo de dados

**Catálogo** (`conves-catalogo`), substituído por inteiro a cada atualização:

- `CardSet`: código, nome, tipo, lançamento, idioma e `ownPrefixes`, que define o set básico.
- `Card`: atributos de jogo, um por código.
- `Printing`: cada impressão, com variante, raridade, acabamentos e imagem. O `id` é `tcg:<id do produto no TCGplayer>`, porque o código da carta não distingue variantes.
- `SealedProduct`: produto fechado, com tipo deduzido do nome.
- `PriceFile`: preço de mercado em USD, de impressões (por acabamento) e selados, com fonte e data.
- `PriceHistory`: preços passados em datas escolhidas, com o câmbio de cada data. Fica em tabela separada e só é lido onde há gráfico.
- `FxRate`: dólar PTAX de venda, dentro do manifesto.

**Coleção** (`conves-colecao`), só do usuário:

- `CollectionItem`: um lote, com quantidade, idioma, acabamento, condição, graduação, preço pago, data, local e observação. Aceita um valor atual próprio, para graduadas e japonesas. Leva um `snapshot` com código, nome, variante e set, e por isso continua legível se a impressão sumir do catálogo.
- `SealedItem`: selado, com quantidade, preço pago, data e local.
- `WishlistItem`: um por impressão, com prioridade e preço-alvo.
- `Binder`: nome, 3 ou 4 colunas e a sequência de bolsos; não altera a coleção.
- `Deck`: nome, formato (Standard ou Extra), Leader e `DeckCard` (código, nome e quantidade); não altera a coleção.
- `Match`: uma partida, com resultado, quem começou, Leader do adversário, data e observação. Guarda nome e Leader do deck, e por isso continua legível se o deck for excluído.
- `Sale`: uma venda, com preço por cópia, taxas, data e câmbio do dia do registro. Guarda uma cópia do lote vendido, de carta ou selado: dele saem o custo e a devolução, se for desfeita.
- `Opening`: um produto aberto, com unidades, preço pago, data, câmbio do dia do registro e as cartas que saíram (`OpenedCard`), cada uma com o preço em dólar de quando foi anotada. Guarda o lote de selados de origem, para poder devolvê-lo.
- `ManualPrice`: preço em reais informado para uma impressão ou selado.
- `PortfolioDay`: valor e custo do dia, em real e dólar.
- `CloudLink` e `CloudBase`: repositório, token e último estado em comum com a nuvem. Ficam em tabela própria, fora do backup.
- `Settings`: tema, moeda, câmbio informado, cópias para guardar.

A fila do scanner, o zoom e a troca em andamento (`Trade`: cartas e dinheiro de cada lado) ficam no `localStorage`: são rascunho, não coleção, e por isso não entram no backup.

## Decisões

- **Dois bancos separados.** A atualização do catálogo não tem acesso ao banco da coleção.
- **Fonte: TCGCSV.** Era a mais completa das avaliadas, autoriza o uso e não exige chave. Bloqueia chamadas do navegador, e por isso o download acontece na Action.
- **Trocar de fonte.** No app, basta outra implementação de `CatalogSource`. Se só a origem mudar, basta outro script que gere os mesmos JSON.
- **Set básico.** Em boosters, um de cada código com o prefixo do set; SPs e reimpressões de outros sets contam só no master. Em decks e premium boosters, todo código conta. DON!! não tem código e só conta no master.
- **Acabamento é campo do lote.** Cerca de 90 impressões existem em normal e foil. Separá-las em duas deixaria os `id` instáveis, porque a fonte só informa o acabamento quando há preço. No master, ter um dos dois basta.
- **Toque rápido só mexe no lote simples.** Um lote com qualquer detalhe só muda pela ficha da carta.
- **Ordem dos preços.** Valor do lote, depois preço informado para a carta, depois mercado convertido. Carta japonesa sem valor próprio fica sem preço, porque a fonte só cobre a versão em inglês.
- **Lucro só de quem tem custo e preço.** Comparar o valor de tudo com o custo de uma parte daria um lucro falso.
- **Venda guarda o câmbio.** O lucro de uma venda não muda com o dólar de amanhã. Vale o câmbio do dia do registro, mesmo que a data informada seja outra.
- **Lucro da coleção e de vendas ficam separados.** Um muda com o mercado; o outro já aconteceu.
- **Desfazer venda não apaga mudanças.** As cópias somam no lote de origem se ele continua igual; se mudou, voltam como lote à parte.
- **Abertura é gravada aos poucos.** Cada carta anotada vai para o banco na hora, junto com a coleção e na mesma transação. Um box pode ser aberto em vários dias.
- **Dividir o preço é um passo à parte, não automático.** Refazer a conta a cada carta anotada mexeria em dezenas de lotes por toque. A divisão usa o preço do dia em que a carta foi anotada, para não mudar com o mercado, e deixa de fora as sem preço. `CostSplit` guarda o valor e os lotes que o receberam: é o que permite desfazer, refazer e não tocar em preço corrigido à mão.
- **O custo existe em um lugar só.** Se o produto volta aos selados, a parte sai das cartas.
- **Tirar carta da abertura só mexe em lote sem detalhes.** Se a cópia já ganhou condição, preço ou local, ela fica na coleção, e o app avisa.
- **Scanner e cadastro em lote servem à abertura** com `?abertura=<id>` no endereço. A fila do scanner é separada por abertura.
- **Custo do set básico usa a variante mais barata dentro do set**, a mesma regra do progresso. Impressões de outros sets não contam.
- **Dois gráficos de evolução.** "Registro diário" é o que o app gravou em cada dia de uso. "Cartas de hoje" refaz o valor dos itens atuais a preços passados, e por isso funciona desde o primeiro dia.
- **Altas e baixas usam o câmbio de hoje nas duas pontas.** Medem a carta, não o dólar. Os gráficos usam o câmbio de cada data.
- **Datas do histórico.** Os últimos 13 domingos, o dia 1º de 12 meses e os pontos de 1, 7, 30 e 90 dias. Cada dia já baixado para o catálogo vira histórico, então a Action quase não busca arquivos antigos.
- **Câmbio na Action, não no app.** Evita depender de outra rede no celular. Um câmbio informado em Ajustes tem prioridade.
- **Deck guarda códigos, não variantes.** Para jogar, qualquer arte serve. Por isso "o que falta" soma todas as variantes que o usuário tem, e o custo usa a mais barata de cada código.
- **Regulamento separado do código.** Banidas, pares e blocos ficam em `regulation.ts`, transcritos das páginas oficiais e com a data de conferência na tela. O app não consulta o site oficial sozinho.
- **Restrições do Leader saem do texto da carta.** Alguns Leaders limitam tipo ou custo, ou usam menos DON!!, e algumas cartas aceitam qualquer número de cópias. Ler o texto cobre também cartas futuras com a mesma redação. Redação desconhecida gera aviso.
- **Validar não impede de salvar.** Um deck incompleto ou irregular pode ser guardado; a tela lista o que está errado.
- **Bloco desconhecido é aviso, não erro.** A fonte do catálogo não informa o bloco das cartas.
- **OCR do código, não reconhecimento da imagem.** O código fica sempre no mesmo canto, no mesmo tamanho e na mesma fonte, e basta para achar a carta. A variante é escolhida pela pessoa, porque o código é igual em todas.
- **Achar a linha antes do OCR.** O Tesseract lê bem uma linha isolada e mal um recorte com moldura e arte. `codeLine.ts` separa a linha pelo tamanho das letras, endireita e entrega preto no branco.
- **Só vale código que existe e em que quadros diferentes concordam.** Um quadro pode trocar 8 por 6 e cair em outra carta real. Dois quadros iguais bastam; promos, com menos caracteres, pedem três.
- **Variante sem escolha não é salva.** Fica na fila, que sobrevive ao fechamento do app.
- **Leitor fora da instalação inicial.** São cerca de 7 MB em disco. Só quem abre o scanner baixa, e daí em diante ele funciona offline.
- **Comparar troca não mexe na coleção; "Troca feita" mexe.** Com lotes diferentes da mesma carta, o app sugere de qual tirar, e a pessoa confirma. Os dois lados são gravados em uma transação só.
- **Desfazer confere antes.** Só devolve as cartas se elas ainda estiverem como a troca deixou, para não apagar uma mudança mais nova.
- **Imagem desenhada no aparelho.** Usa as miniaturas já em cache e não envia nada a servidor. Fica pronta antes do toque, porque o navegador só abre o compartilhamento logo depois dele.
- **Empate conta como partida jogada.** Taxa de vitória é vitórias sobre o total.
- **Carta sem preço não vira zero em silêncio.** A comparação avisa que está incompleta e não mostra percentual até haver um valor combinado.
- **Sincronizar é juntar três estados.** Cada aparelho guarda o último estado em comum com a nuvem. Comparando com ele, sabe-se quem mudou, incluiu ou excluiu cada item, sem precisar marcar exclusões nos dados.
- **Conflito no mesmo item: vale o mais recente.** Entre alterar e excluir, vale alterar, para não perder dados. A comparação usa o relógio de cada aparelho.
- **Nada é gravado às cegas.** O GitHub só aceita a gravação de quem leu a versão atual. Se outro aparelho gravou antes, a rodada recomeça. O que muda no app durante a rodada não é tocado e sobe na seguinte.
- **Arquivo ilegível ou de versão mais nova interrompe tudo.** O app avisa e não grava por cima.
- **O arquivo da nuvem é um backup, com um item por linha.** O histórico do GitHub fica legível, e cada versão pode ser importada.
- **Retrato diário não provoca envio sozinho**, exceto no primeiro de cada dia. Ele se refaz a cada abertura, e dois aparelhos com câmbios diferentes ficariam se corrigindo.
- **Trocar de serviço.** Basta outra implementação de `CloudFile`: conferir, ler e gravar com versão.
- **Backup é tudo ou nada; CSV aproveita as linhas boas** e lista as ruins.
- **Correções manuais.** `scripts/catalog/corrections.json` conserta erros da fonte em atributos que afetam filtros e decks.

## Limites conhecidos

- Catálogo e preços só da versão em inglês, sem preço por condição.
- Custos em dólar são convertidos pelo câmbio de hoje, não pelo da compra. Em vendas, pelo do dia do registro.
- Cartas dadas em troca não entram no lucro de vendas.
- Cartas de uma abertura entram sem preço pago até a pessoa dividir o preço. Venda feita antes da divisão continua sem custo.
- O valor de uma abertura considera todas as cartas anotadas, mesmo as que já foram vendidas ou trocadas.
- A mesma abertura alterada em dois aparelhos sem internet não junta as cartas: vale a versão mais recente.
- O custo do set é soma de preços de mercado, sem frete, impostos nem diferença entre lojas.
- Graduada sem valor próprio conta pelo preço da carta sem graduação; a tela avisa.
- O retrato diário só é gravado nos dias em que o app é aberto.
- O tipo dos selados vem do nome do produto e pode errar em casos raros.
- A lista de banidas precisa ser atualizada à mão em `regulation.ts` quando sair uma nova.
- 27 promos e os sets ainda não lançados estão sem bloco confirmado.
- "O que falta" olha um deck por vez: a mesma cópia conta em todos os decks que a usam.
- O scanner foi medido com imagens reais degradadas por programa, não com um celular. Cópias da mesma carta trocadas dentro da moldura contam como uma; use o botão +.
- A mesma carta cadastrada à mão em dois aparelhos antes de sincronizar vira dois lotes, e as cópias se somam.
- A mesma carta somada em dois aparelhos sem internet não soma as duas mudanças: vale a mais recente.
- A cada mudança o arquivo inteiro é enviado: cerca de 0,4 KB por lote. O GitHub aceita até 100 MB.
- Só há uma troca em andamento por vez, sem histórico, e o desfazer some ao sair da tela.
- O total da imagem compartilhada usa o preço de mercado da carta comum, e pode diferir da aba Valor, que considera graduação e valor por lote.
- O scanner não lê DON!!, que não tem código, nem distingue variantes.
- Algumas cartas não têm imagem na fonte, e outras trazem a marca "SAMPLE".
- A fonte tem erros pontuais de digitação. Para corrigir um, edite `corrections.json`.
