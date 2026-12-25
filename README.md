# Convés

App pessoal para controlar uma coleção de One Piece Card Game. Roda no navegador, instala no celular, mostra quanto ela vale, registra vendas e aberturas de boxes, monta e confere decks, registra partidas, lê cartas pela câmera, funciona sem internet e não tem conta nem mensalidade. A coleção fica só no seu aparelho, a menos que você ligue a sincronização com um repositório privado seu.

> Projeto não oficial, sem afiliação com Bandai, Shueisha ou Toei Animation. O repositório não contém textos, preços nem imagens de cartas.

- [Arquitetura, stack e modelo de dados](docs/ARQUITETURA.md)
- [Entregas por fase](docs/ENTREGAS.md)

## Rodar no computador

Precisa de Node 22 ou mais novo.

```sh
npm install
npm run catalog   # baixa o catálogo real e um ano de preços (cerca de 45 s e 120 MB; nas próximas vezes usa o cache)
npm run dev
```

Sem internet, `npm run catalog:sample` cria um catálogo pequeno com cartas fictícias.

| Comando | O que faz |
|---|---|
| `npm test` | Testes de progresso, filtros, valor, vendas, aberturas, custo para completar set, histórico, câmbio, pastas, decks, leitura do scanner, trocas, compartilhamento, partidas, CSV, backup, sincronização entre aparelhos, atualização do catálogo e normalização |
| `npm run lint` | Verificação estática |
| `npm run build` | Checa tipos e gera `dist/` |
| `npm run preview` | Serve o `dist/`, com o modo offline ativo |
| `npm run icons` | Refaz os PNGs a partir de `public/icons/icon.svg` |

## Publicar no GitHub Pages

1. Em **Settings → Pages**, escolha **Source: GitHub Actions**. Só é preciso uma vez.
2. Faça push na `main`, ou rode **Actions → Publicar → Run workflow**.
3. O endereço será `https://lucas-medeiros.github.io/app-one-piece-tcg-card-collector/`.

O workflow também roda todo dia para atualizar catálogo, preços e câmbio. Se o catálogo vier incompleto, a publicação falha e a versão anterior continua no ar. Se faltar só o câmbio ou um dia do histórico, ela segue, e o app mantém o último câmbio conhecido.

**Atenção:** em repositórios públicos, o GitHub desativa workflows agendados após 60 dias sem atividade no repositório. O app continua funcionando, mas com preços parados. Para reativar, abra **Actions → Publicar → Enable workflow**.

## Instalar no celular

- **iPhone:** abra o endereço no Safari, toque em Compartilhar e em **Adicionar à Tela de Início**.
- **Android:** abra no Chrome, toque no menu ⋮ e em **Instalar app**.

Instale antes de cadastrar a coleção: no iPhone, o app instalado e o Safari guardam dados separados.

## Scanner

Em **Coleção → Scanner**, encaixe os cantos de baixo da carta na moldura. O app lê o código impresso, e na conferência você escolhe a variante pelas imagens. Nada entra na coleção antes disso.

- **Primeira vez:** o leitor é baixado (cerca de 5 MB) e pede internet. Depois funciona sem ela. As imagens da câmera nunca saem do aparelho.
- **Imagem embaçada:** afaste o celular e aumente o zoom. Muitos aparelhos não focam a menos de 15 ou 20 cm.
- **Várias cópias da mesma carta:** toque em +, ou tire a carta da moldura antes de mostrar a próxima.
- **Não leu:** use **Foto** ou digite o código ali mesmo. Letras vazadas e códigos sobre a ilustração são os casos mais difíceis.
- **Câmera negada:** libere nos ajustes do navegador. No iPhone, em Ajustes → Apps → Safari → Câmera.

## Vendas

Abra a carta em **Coleção**, ou o produto em **Selados**, e toque em **Vender**. As cópias saem da coleção, e o resultado fica em **Valor → Vendas**.

- O lucro só aparece se o lote tiver **preço pago**. Sem ele, a venda entra apenas no total recebido.
- As taxas são da venda toda, não por cópia.
- Errou? Toque na venda para corrigir, ou use **Desfazer venda** para devolver as cartas.

## Aberturas

Abriu um box ou booster? Em **Coleção → Selados**, toque no produto e em **Abrir**. Se ele não estava nos selados, vá em **Aberturas → Registrar abertura**.

- Anote o que saiu com **Escanear**, **Escolher** ou **Digitar códigos**. As cartas entram na coleção junto; não as cadastre de novo.
- Já tinha cadastrado as cartas? Desmarque **Pôr na coleção** ao registrar.
- Com o preço pago preenchido, o app diz se valeu o preço, com os valores de hoje.
- Depois de anotar tudo, **Dividir o preço entre as cartas** guarda em cada uma a parte dela como preço pago, e a venda passa a mostrar lucro. Divida antes de vender.
- Para corrigir ou excluir, toque no lápis. Na exclusão, você decide o que volta atrás.

## Completar um set

A página do set mostra quanto custa o que falta, conforme o modo escolhido: no **básico**, a variante mais barata de cada código; no **master**, todas as impressões. Toque no valor ou em **Lista** para ver carta por carta, mandar tudo para os desejos ou copiar em texto. É preço de mercado, sem frete nem impostos.

## Trocas

Em **Coleção → Trocas**, escolha o que você dá e o que recebe, com dinheiro de qualquer lado se precisar. O app soma os dois lados e mostra de quem é a vantagem.

- O preço vem do mercado. Para carta graduada, desgastada ou sem preço, use **Combinar valor**: vale só naquela troca.
- **Resumo em texto** gera a proposta para mandar à outra pessoa.
- **Troca feita** atualiza a coleção: tira o que você deu e inclui o que recebeu. Se houver lotes diferentes da mesma carta, você confere de qual sai. Antes desse botão, nada muda.
- **Desfazer** aparece logo depois e vale até você sair da tela de trocas ou mexer nessas cartas.

## Compartilhar

Em **Coleção** e em **Desejos**, o botão **Compartilhar** gera imagem ou texto, com ou sem preços. Na coleção, ele leva a lista que está na tela: todas, repetidas ou para troca. As imagens são criadas no aparelho, com 30 cartas cada e no máximo 10 por vez; o texto leva todas.

## Sincronizar aparelhos (opcional)

A mesma coleção no celular e no computador, guardada em um repositório **privado** seu no GitHub. É grátis e não passa por nenhum outro servidor.

**No primeiro aparelho**, abra **Ajustes → Ligar sincronização**. Os links dos dois primeiros passos já vêm preenchidos:

1. Crie o repositório privado, por exemplo `conves-dados`. Pode ficar vazio.
2. Crie um token de acesso (*fine-grained*) só para ele: em **Repository access**, marque **Only select repositories** e escolha o repositório; em **Permissions**, confira **Contents: Read and write**.
3. Cole no app o nome do repositório e o token.

**Nos outros aparelhos**, repita os passos 2 e 3 com o mesmo repositório. Se os dois lados já tiverem dados, o app pergunta se junta ou se fica só com os do GitHub.

- **Quando acontece:** ao abrir o app, ao voltar para ele e poucos segundos depois de cada mudança. Sem internet, tudo continua funcionando e sobe depois.
- **Conflito:** a junção é item por item. Se o mesmo item mudar em dois aparelhos antes de sincronizar, vale a mudança mais recente.
- **O que não sincroniza:** tema, moeda, câmbio informado, a fila do scanner e a troca em andamento.
- **Voltar no tempo:** no repositório, abra `conves.json` → **History**, escolha uma versão e baixe o arquivo. No app, use *Importar arquivo* → *Substituir tudo*. A volta vale para todos os aparelhos.
- **Token vencido:** aparece um ponto em Ajustes. Crie outro e use **Trocar token**. As cartas continuam no aparelho.

**Segurança.** O token fica no banco local do navegador e não entra no backup, no repositório nem neste código. Quem conseguir o token lê e altera a coleção, mas não o resto da conta, desde que ele tenha sido criado só para esse repositório. Se perder um aparelho, revogue o token dele em **GitHub → Settings → Developer settings**. Outros sites publicados em `lucas-medeiros.github.io` dividem o mesmo armazenamento do navegador com o Convés: não publique ali nada em que você não confie. O app se recusa a usar um repositório público.

## Backup

Em **Ajustes**, *Fazer backup (JSON)* salva tudo: cartas, selados, desejos, pastas, decks, partidas, vendas, aberturas, preços informados e o registro diário de valor. Para restaurar ou levar a outro aparelho, use *Importar arquivo*. O CSV leva só as cartas e serve para editar em planilha: ao reimportar, a coluna `id_lote` atualiza os lotes em vez de duplicar.

CSV mínimo:

```csv
codigo;quantidade
OP01-001;3
ST01-012;1
```

Outras colunas aceitas: `variante`, `set`, `idioma` (EN, JP), `acabamento` (normal, foil), `condicao` (NM, LP, MP, HP, DMG), `graduadora` (PSA, BGS, CGC), `nota`, `preco_pago`, `moeda` (BRL, USD), `data`, `local`, `observacao`, `valor_atual_brl`.

Backups das fases anteriores continuam valendo.

## Partidas

Abra um deck e vá em **Partidas → Registrar partida**. Só o resultado é obrigatório; quem começou, o Leader do adversário, a data e a observação ajudam a ver onde o deck vai bem ou mal. O resumo de todos os decks fica em **Decks → Partidas**. A taxa de vitória é o número de vitórias sobre todas as partidas, com os empates na conta. Excluir um deck não apaga as partidas dele.

## Decks: quando sair uma lista de banidas nova

As regras que mudam ficam em um arquivo só, `src/domain/regulation.ts`, com os links oficiais no topo:

- `banned`, `pairs` e `restricted`: cartas banidas, pares proibidos e cartas com limite menor.
- `blocks`: o bloco de cada set novo. Sem isso, o app avisa "Bloco não confirmado", mas não bloqueia a carta.
- `blockOverrides`: promos e cartas que mudaram de bloco.
- `effectiveFrom` e `checkedAt`: datas mostradas na tela do deck.

Depois do push na `main`, o app se atualiza sozinho. A troca anual de blocos do Standard, em 1º de abril, já é automática.

A lista em texto usa o formato do OPTCGSim, uma carta por linha:

```
1xOP01-001
4xOP01-016
```
