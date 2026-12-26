# Entregas por fase

## Ajustes

- 24/12/2026: na tela Sets, os extra boosters (EB) passaram a aparecer junto dos boosters OP, por data de lançamento.

## Preço do box dividido entre as cartas (25/12/2026)

- Na página da abertura, **Dividir o preço entre as cartas** grava em cada uma, como preço pago, uma parte do que foi pago, em proporção ao valor de quando foi anotada. A soma bate com o total, em centavos.
- Com isso, a venda de uma carta aberta mostra lucro, e a aba Valor conta o custo do box.
- Se cartas ou preço mudarem depois, o app avisa e oferece refazer. Dá para desfazer.
- Preço, condição e local que você preencheu são mantidos.
- Backup JSON no formato 7; os anteriores continuam funcionando.
- Sincronização: o app já sugere o nome do repositório de dados.

**Ficou de fora**
- Passar o custo para vendas feitas antes da divisão.
- Escolher à mão quanto cada carta recebe: para isso, edite o preço pago no lote.

## Registro de aberturas (25/12/2026)

- **Abrir**, na ficha de um selado, tira a unidade de lá e leva junto o preço pago. Também dá para registrar um produto comprado e aberto na hora.
- As cartas que saíram são anotadas pelo scanner, por códigos ou tocando na grade do set, e entram na coleção. Dá para parar e continuar outro dia.
- Resultado: quanto as cartas valem hoje, quanto valiam quando foram anotadas, o que foi pago e quanto o produto valeria fechado.
- Contagem por raridade, com variantes especiais à parte.
- **Coleção → Selados → Aberturas** reúne todas, com o resultado somado.
- Ao excluir, você escolhe se o produto volta aos selados e se as cartas saem da coleção.
- Aberturas no backup JSON (formato 6) e na sincronização; backups anteriores continuam funcionando.

**Ficou de fora**
- Dividir o preço do produto entre as cartas (entregue em seguida).
- Comparar as raridades que saíram com as chances oficiais.
- Separar as cartas por booster dentro de um box.

## Vendas e custo para completar o set (24/12/2026)

**Vendas**
- **Vender**, na ficha da carta ou do selado: quantidade, preço por cópia, taxas, data e observação. Com vários lotes, você escolhe de qual sai.
- As cópias saem da coleção, e a venda guarda o lote como estava, com o preço pago.
- Página **Valor → Vendas**: lucro ou prejuízo já com as taxas, total recebido e filtro por ano. Dá para corrigir ou desfazer uma venda; desfazer devolve as cartas.
- A aba Valor separa o lucro do que ainda está na coleção do lucro em vendas.
- Vendas no backup JSON (formato 5) e na sincronização; backups anteriores continuam funcionando.

**Completar o set**
- Custo do que falta na página de cada set, no básico ou no master, com a lista da mais barata à mais cara ou o contrário.
- Quanto pesam as 5 mais caras, e quantas ficaram sem preço.
- Um botão põe tudo o que falta nos desejos, e outro tira o que ele pôs.

**Ficou de fora**
- Exportar vendas em CSV.
- Vender cartas diferentes de uma vez, dividindo as taxas.
- Contar trocas como venda: carta trocada não entra no lucro.

## Fase 4, parte 4: sincronização entre aparelhos (24/12/2026)

- Opcional, com um repositório privado do próprio usuário no GitHub. Sem servidor e sem custo.
- Leva cartas, selados, desejos, pastas, decks, partidas, preços informados e registro diário.
- Automática ao abrir, ao voltar para o app e depois de cada mudança; funciona offline e sobe depois.
- Junção item por item, exclusões inclusive. Se dois aparelhos gravam ao mesmo tempo, o segundo junta de novo em vez de sobrescrever.
- Ao ligar, o app recusa repositório público e pergunta o que fazer se os dois lados tiverem dados.
- Aviso em Ajustes quando o token vence. Trocar o token não refaz nada.
- O arquivo é um backup comum: qualquer versão do histórico do GitHub pode ser importada.

**Ficou de fora**
- Teste automático com uma conta real do GitHub: os testes usam um GitHub simulado, que segue a documentação da API. A ligação com uma conta real funcionou em 26/12/2026, em um aparelho; falta confirmar entre dois.
- Criptografia do arquivo: ele fica legível para quem tem acesso ao repositório.
- Sincronizar preferências, fila do scanner e troca em andamento.

Com isto, a Fase 4 está completa. O scanner ainda precisa de um teste com celular e cartas de verdade.

## Fase 4, parte 3: troca feita, compartilhamento e partidas (24/12/2026)

**Troca feita**
- Tira da coleção o que você deu e inclui o que recebeu, tudo ou nada.
- Com lotes diferentes da mesma carta, sugere de qual tirar e deixa você mudar. Graduadas só entram na sugestão por último.
- Opções: guardar o valor da troca como preço pago e tirar dos desejos o que chegou.
- Desfazer, enquanto a tela estiver aberta e essas cartas não tiverem mudado de novo.

**Compartilhar**
- Coleção, repetidas, lista de troca e desejos, como imagem ou texto, com ou sem preços.
- Imagens criadas no aparelho, 30 cartas em cada, até 10 por vez.

**Partidas**
- Registro por deck: resultado, quem começou, Leader do adversário, data e observação.
- Taxa de vitória por deck, por Leader enfrentado e começando ou não.
- Resumo de todos os decks. As partidas de um deck excluído continuam no registro.
- Partidas no backup JSON (formato 4); backups anteriores continuam funcionando.

**Ficou de fora**
- Histórico de trocas feitas.
- Registro do dinheiro da troca.
- Rodadas e placar de melhor de três: cada registro é uma partida.

## Fase 4, parte 2: comparador de trocas (24/12/2026)

- Dois lados, "você dá" e "você recebe", com total, diferença e percentual.
- O que você dá sai da coleção, começando pelas cópias que sobram; o que recebe, dos desejos ou do catálogo inteiro.
- Dinheiro de qualquer lado, acabamento normal ou foil, e valor combinado por carta só para aquela troca.
- Avisos: carta sem preço fora da conta e quantidade maior do que a que você tem.
- Resumo em texto para enviar. O rascunho continua no aparelho se o app fechar.

**Ficou de fora**
- Aplicar a troca na coleção (entregue na parte 3) e guardar histórico de trocas.

## Fase 4, parte 1: scanner (24/12/2026)

**Leitura**
- Câmera traseira com moldura, zoom e luz, quando o aparelho oferece.
- OCR do código no próprio aparelho, sem enviar imagens. Funciona offline depois do primeiro uso.
- Leitura contínua: a carta entra na fila quando quadros diferentes concordam.
- Alternativas na mesma tela: foto, ou digitar o código.

**Conferência**
- Todas as variantes de cada código, com imagem, para escolher a sua.
- Cópias da mesma carta podem ser divididas entre variantes.
- Condição, preço, local e outros detalhes para o lote inteiro.
- A fila continua no aparelho se o app fechar, e só o que tem variante escolhida é salvo.

**Medição**

76 cartas reais de todos os tipos, com inclinação, desfoque, sombra, reflexo e ruído simulados, até 8 quadros por carta:

| Câmera simulada | Aceita certa | Trocada por outra | Não leu |
|---|---|---|---|
| Boa | 69 | 2 | 5 |
| Ruim (até 5 quadros, regra anterior) | 59 | 3 | 14 |

As trocas foram entre códigos vizinhos, como OP06-080 e OP06-081, e aparecem na conferência, onde a imagem não bate com a carta. Com a carta ocupando 626 pixels de largura em vez de 940, o acerto por quadro cai de 88% para 49%; por isso o app pede a maior resolução da câmera.

**Ficou de fora**
- Teste em celular de verdade, com cartas de verdade.
- Reconhecimento da variante pela imagem.
- Restante da Fase 4: compartilhamento como imagem, registro de partidas e sincronização.

## Fase 3: decks (24/12/2026)

**Montagem**
- Deck com Leader, formato (Standard ou Extra) e observação; dá para duplicar.
- Busca que mostra só o que o Leader e o formato aceitam, por nome, código, efeito ou característica, com filtros de tipo, custo, counter e "só as que tenho".

**Conferência das regras**
- 1 Leader, 50 cartas, até 4 cópias por código e cores do Leader.
- Restrições escritas em Leaders, deck de DON!! diferente de 10 e cartas sem limite de cópias.
- 6 banidas e 5 pares proibidos da lista oficial de 27/11/2026.
- Blocos do Standard, com as exceções anunciadas pela Bandai.

**Números e compra**
- Curva de custo, custo médio, distribuição de counter, tipos e quantidade de [Trigger].
- Quanto do deck já está na coleção, quanto custa completar, lista de compra e envio do que falta para os desejos.

**Texto e dados**
- Importar e exportar no formato do OPTCGSim; a importação aceita outras variações comuns.
- O cadastro em lote também passou a aceitar `4xOP01-016`.
- Decks no backup JSON; backups anteriores continuam funcionando.

**Ficou de fora**
- Teste da lista dentro do próprio OPTCGSim.
- Atualização automática da lista de banidas.
- Escolha da arte de cada carta do deck.
- Reserva de cópias entre decks.

## Fase 2: valor e organização (24/12/2026)

**Valor**
- Total, custo e lucro ou prejuízo, com aviso do que ficou fora da conta.
- Gráfico do valor registrado a cada dia de uso e gráfico dos itens de hoje a preços de até um ano atrás.
- Altas e baixas em 7, 30 e 90 dias, e as 10 cartas mais valiosas.
- Preço passado na ficha de cada carta.
- Dólar PTAX diário, com fonte e data; dá para informar outro câmbio.
- Preço em reais informado por carta ou selado, e valor próprio por lote para graduadas e japonesas.

**Organização**
- Desejos com prioridade, preço-alvo e aviso no menu quando o preço chega lá.
- Pastas com páginas 3x3 ou 4x3: mover, trocar de lugar e preencher com um set inteiro.
- Selados: 467 produtos no catálogo, somados ao valor da coleção.
- Backup com todos os dados novos; backups da Fase 1 continuam funcionando.

**Ficou de fora**
- Cartas japonesas no catálogo e com preço automático.
- CSV de selados e desejos (estão no backup JSON).
- Notificação com o app fechado: exigiria um servidor.

## Fase 1: catálogo e coleção (24/12/2026)

**Catálogo**
- 92 sets e 7.664 impressões: boosters, extra, premium, starter decks, promos e DON!!.
- Busca por nome ou código, sem depender de acento, hífen ou pontuação.
- Filtros por set, cor, tipo, variante, raridade, custo, power, counter, atributo, característica, efeito e "tenho / não tenho".
- Ficha com imagem grande, texto, atributos, todas as variantes do código e preço com fonte e data.

**Coleção**
- Somar e tirar com um toque na grade.
- Cadastro em lote por códigos, com conferência e troca de variante antes de salvar.
- Lotes com condição, idioma, acabamento, graduação, preço pago, data, local e observação.
- Progresso por set, básico ou master, e lista do que falta para copiar ou salvar.
- Repetidas e lista de troca, com número ajustável de cópias para guardar.

**Dados e app**
- Exportação e importação em CSV; backup e restauração em JSON.
- Instalável, offline, tema claro e escuro.
- Preço em reais com câmbio informado à mão.
- Publicação e atualização diária automáticas.

**Ficou para depois**
- Fase 3: decks, com banlist e formato Standard.
- Fase 4: scanner, comparador de trocas, compartilhamento, nuvem e partidas.
