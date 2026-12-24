# Convés

App pessoal para controlar uma coleção de One Piece Card Game. Roda no navegador, instala no celular, mostra quanto ela vale, funciona sem internet e não tem conta nem mensalidade. A coleção fica só no seu aparelho.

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
| `npm test` | Testes de progresso, filtros, valor, histórico, câmbio, pastas, CSV, backup, sincronização e normalização |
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

## Backup

Em **Ajustes**, *Fazer backup (JSON)* salva tudo: cartas, selados, desejos, pastas, preços informados e o registro diário de valor. Para restaurar ou levar a outro aparelho, use *Importar arquivo*. O CSV leva só as cartas e serve para editar em planilha: ao reimportar, a coluna `id_lote` atualiza os lotes em vez de duplicar.

CSV mínimo:

```csv
codigo;quantidade
OP01-001;3
ST01-012;1
```

Outras colunas aceitas: `variante`, `set`, `idioma` (EN, JP), `acabamento` (normal, foil), `condicao` (NM, LP, MP, HP, DMG), `graduadora` (PSA, BGS, CGC), `nota`, `preco_pago`, `moeda` (BRL, USD), `data`, `local`, `observacao`, `valor_atual_brl`.

Backups da Fase 1 continuam valendo.
