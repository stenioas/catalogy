# Home: um card por variante e estado Seminovo

## Problem Statement

A home escolhe uma variante por anúncio, em geral a de menor preço. Quem olha a vitrine não vê as outras cores ou estados que já estão em estoque. O catálogo também não tem o estado Seminovo (`likenew`).

O resultado é um card por variante encomendável em estoque, com o título da ficha, a foto da variante e o selo de Seminovo, Openbox ou Usado. Anúncio só de sob encomenda continua com um card de capa.

## Goals

- [ ] Cada variante encomendável com disponibilidade `available` ou `coming_soon` vira um card.
- [ ] Anúncio sem estoque e com variante elegível sob encomenda mostra um card de capa.
- [ ] `likenew` entra no contrato, no filtro Seminovos e no selo, sem alterar `product.json` já gravados.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Reclassificar `product.json` existentes | O plano fecha: nenhum produto atual muda de estado |
| A mesma cor em dois estados | A combinação de eixos continua única; `likenew` é estado da variante |
| Selo Novo na home | Novo e Disponível não ganham selo |
| Voltar a escolher o menor preço | A regra nova substitui essa escolha no catálogo com condição na variante |
| O parser de cadastro escolher `state` | O fluxo continua omitindo `state`; a leitura ausente continua `new` |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Campos novos de `CatalogCard` | `title` exibido, `productTitle` para ordenar, `state` efetivo, `cover` | O plano pede esses quatro dados. `variantIndex` fica só na ordenação interna | y |
| Capa guarda `state`, mas não mostra selo | `cover: true` impede o selo, qualquer que seja o estado | A capa de estados misturados não tem um estado único para exibir | y |
| Chave do `<li>` | `card.path` mais `card.listingId` | O plano exige chave distinta por variante. O path com `?v=` separa eixos; o id do anúncio separa produtos | y |
| Altura estimada do card eager | `HOME_CARD_BODY_PX` sobe de 120 para 158 | Uma linha extra de título (~18px) e uma fileira de selo em card que antes não tinha selo (~20px) | n |
| Testes que exigem um card e o menor preço | Reescrever a expectativa para a regra nova quando o fixture já tem a condição na variante | O plano manda atualizar essas expectativas. O caminho legado de `availabilityStatus` no anúncio permanece | y |
| Contagem 45 para 53 | Snapshot de 5 de dezembro de 2026, não invariante de teste | O catálogo muda quando entra produto. A verificação usa os anúncios nomeados no plano | y |
| Validação de entrada | O schema aceita `likenew` e rejeita valor fora de `new`, `likenew`, `openbox`, `used`, `defective` | Único limite desta feature | y |
| Falha parcial, idempotência, auth, expiração, observabilidade e dependência externa | N/A porque a home é função pura do catálogo estático, sem gravação, sessão ou rede | Nada disso existe neste fluxo | y |
| Concorrência | N/A porque a ordenação é determinística e não há escrita concorrente | A ordem está em CARD-16 | y |
| Integridade de estado | `defective` não é estoque, não gera card e não suprime a capa sozinho | Fechado no plano | y |

**Open questions:** none

---

## User Stories

### P1: Card por variante em estoque ⭐ MVP

**User Story**: Como quem olha a vitrine, quero um card para cada variante em estoque para ver preço, foto e título daquela variante.

**Why P1**: Sem isso a home continua escondendo variantes encomendáveis.

**Acceptance Criteria**:

1. WHEN um anúncio tem `enabled` diferente de `false` e duas variantes com `orderable` diferente de `false`, disponibilidade `available` e estado diferente de `defective` THEN o sistema SHALL devolver dois cards em Todos, cada um com o `price`, a `mainImage` e o `listPrice` da própria variante.
2. WHEN a variante tem eixos THEN o card de variante SHALL usar o título de `pageTitle` e um path com `?v=`.
3. WHEN a variante não tem eixos THEN o card de variante SHALL usar só o título do produto.
4. WHEN um anúncio tem uma variante elegível `available` e outras elegíveis `on_order` THEN o sistema SHALL devolver só o card da variante `available`.
5. WHEN um anúncio tem uma variante elegível `coming_soon` e outras elegíveis `on_order` THEN o sistema SHALL devolver só o card `coming_soon`.
6. WHEN o filtro é Todos THEN o sistema SHALL NOT devolver card de variante com estado efetivo `defective`.
7. IF um anúncio tem só variantes elegíveis `on_order` e também uma variante `defective` THEN o sistema SHALL devolver um card de capa em Todos.
8. WHEN um anúncio tem `enabled: false` THEN o sistema SHALL NOT devolver card desse anúncio.
9. WHEN o produto não passa no filtro de gênero THEN o sistema SHALL NOT devolver card das variantes dele.
10. WHEN o produto passa no filtro de gênero THEN as variantes elegíveis SHALL seguir a regra de estoque ou de capa.

**Independent Test**: Um fixture com duas variantes `available` devolve dois cards com preços e paths diferentes, e a irmã `on_order` não aparece.

---

### P1: Capa de sob encomenda ⭐ MVP

**User Story**: Como quem olha a vitrine, quero um único card de capa quando o anúncio só existe sob encomenda para não ver um card por cor que ainda não está em estoque.

**Why P1**: A regra de estoque só fica correta se a capa continuar existindo para o resto do catálogo.

**Acceptance Criteria**:

1. WHEN todas as variantes elegíveis estão `on_order` THEN o sistema SHALL devolver um único card de capa, mesmo com vários eixos.
2. The card de capa SHALL usar só o título do produto, a foto `images[0]`, o path `/product/:slug/:listingId` sem `?v=`, `availabilityStatus` `on_order`, sem `price`, com `campaign` nula e `offers` vazio.
3. The card de capa SHALL ter `cover` verdadeiro.
4. WHILE `cover` é verdadeiro a home SHALL NOT renderizar selo de estado.

**Independent Test**: Um anúncio só com variantes `on_order` devolve um card sem query `v` e sem preço.

---

### P1: Estado Seminovo ⭐ MVP

**User Story**: Como operador do catálogo, quero gravar `likenew` para a vitrine e a ficha dizerem Seminovo.

**Why P1**: O selo e o filtro dependem do valor existir no contrato.

**Acceptance Criteria**:

1. The schema da variante SHALL aceitar `state` `likenew`.
2. IF `state` está fora de `new`, `likenew`, `openbox`, `used` e `defective` THEN o schema SHALL rejeitar a variante.
3. WHEN `state` está ausente THEN `effectiveState` SHALL ser `new`.
4. The sistema SHALL rotular `likenew` como `Seminovo`.
5. The ordem dos estados SHALL ser `new`, `likenew`, `openbox`, `used`, `defective`.

**Independent Test**: `ProductSchema` aceita `likenew`, rejeita `refurbished`, e `STATE_LABEL.likenew` é `Seminovo`.

---

### P1: Filtros da home ⭐ MVP

**User Story**: Como quem filtra a vitrine, quero Seminovos entre Novos e Openbox para achar esse estado sem misturar com Novo.

**Why P1**: O valor novo não aparece se o filtro não existir.

**Acceptance Criteria**:

1. WHEN o filtro é `likenew` THEN o sistema SHALL devolver cada variante de estoque com estado `likenew` e SHALL NOT devolver variante `new`, `openbox` ou `used`.
2. WHEN o filtro é `new` THEN o sistema SHALL devolver só estado `new` e SHALL NOT devolver `likenew`.
3. WHEN o filtro é `likenew` e todas as variantes elegíveis estão `on_order` e todas têm estado `likenew` THEN o sistema SHALL devolver um card de capa.
4. WHEN a capa tem estados elegíveis misturados THEN o sistema SHALL incluir essa capa em Todos e no gênero do produto e SHALL NOT incluí-la em `new`, `likenew`, `openbox` nem `used`.
5. WHEN o filtro é uma etiqueta de oferta ou campanha e o anúncio só tem sob encomenda e alguma variante elegível casa com a etiqueta THEN o sistema SHALL devolver um card de capa.
6. WHEN o filtro é uma etiqueta de oferta ou campanha e nenhuma variante elegível casa THEN o sistema SHALL omitir o anúncio.
7. WHEN o filtro é uma etiqueta de oferta ou campanha e há estoque THEN o sistema SHALL devolver um card por variante de estoque que casa com a etiqueta.
8. WHEN o filtro é Todos THEN o sistema SHALL incluir variante `likenew` em estoque.
9. WHEN uma pílula não tem card THEN a home SHALL desabilitar essa pílula.

**Independent Test**: Filtro `likenew` lista só esse estado; capa mista sai dos filtros de estado e permanece em Todos.

---

### P1: Ordem dos cards ⭐ MVP

**User Story**: Como quem percorre a vitrine, quero as variantes do mesmo produto juntas, na ordem do JSON, dentro do mesmo grupo de disponibilidade.

**Why P1**: Ordenar pelo título exibido separaria as variantes do Tomi.

**Acceptance Criteria**:

1. The sistema SHALL ordenar os cards por disponibilidade `available`, depois `coming_soon`, depois `on_order`, depois pelo título do produto com `compareTitles` em `pt-BR`, depois pelo slug, depois pela posição do anúncio no produto, depois pela posição da variante no array quando o anúncio e a disponibilidade são os mesmos.
2. The chave de ordenação SHALL usar `productTitle`, não o título exibido com eixos.
3. WHEN o anúncio ainda traz `availabilityStatus` no próprio anúncio THEN o sistema SHALL manter a seleção legada de um card, inclusive a de menor preço.

**Independent Test**: Duas variantes Disponíveis do mesmo anúncio saem na ordem do array, depois do título do produto, e não na ordem do título com eixo.

---

### P2: Selo, título e ficha

**User Story**: Como quem olha o card, quero o selo de estado acima do título e o título em duas linhas para ler a variante sem abrir a ficha.

**Why P2**: O card já existe no P1; esta história é a apresentação.

**Acceptance Criteria**:

1. The fileira de pílulas SHALL mostrar Seminovos entre Novos e Openbox, depois das etiquetas de `labels.json`, na ordem Feminino, Masculino, Novos, Seminovos, Openbox, Usados.
2. WHEN a query é `?filter=likenew` THEN a home SHALL marcar a pílula Seminovos.
3. WHEN o estado efetivo é `new` ou a disponibilidade é `available` THEN o card SHALL NOT mostrar o selo correspondente.
4. WHEN o estado é `likenew`, `openbox` ou `used` THEN o card SHALL mostrar o selo desse estado acima do título, antes do selo de disponibilidade.
5. WHEN a disponibilidade é `coming_soon` e o estado tem selo THEN os dois selos SHALL ficar acima do título, estado primeiro e disponibilidade ao lado.
6. The selo de estado na home SHALL usar o laranja já usado fora de Novo, `text-xs` e cantos de 4px.
7. The título do card SHALL usar `line-clamp-2`.
8. WHEN o estado da ficha é `likenew` THEN a ficha SHALL mostrar Seminovo em laranja com o ícone PackageOpen.
9. WHEN o estado da ficha é `new` THEN a ficha SHALL mostrar Novo em verde com PackageCheck.
10. WHEN o estado da ficha é `openbox` THEN a ficha SHALL mostrar Openbox em laranja com PackageOpen.
11. The ficha SHALL continuar mostrando o estado Novo.
12. The `<li>` da grade SHALL ter chave distinta para cada variante do mesmo anúncio.
13. The ofertas do card SHALL continuar acima dos selos.

**Independent Test**: Um fixture `likenew` mostra o selo Seminovo na home e Seminovo laranja com PackageOpen na ficha. Card Novo disponível não tem esses selos.

---

### P2: Contrato escrito

**User Story**: Como operador, quero o contrato e o cadastro citando `likenew` para gravar Seminovo sem o parser inventar estado.

**Why P2**: O código aceita o valor no P1; o texto evita cadastro errado.

**Acceptance Criteria**:

1. The `docs/contrato-relogio.md` SHALL listar `likenew` com o rótulo Seminovo.
2. The `README.md` SHALL descrever um card por variante em estoque, a capa de sob encomenda e a pílula Seminovos.
3. The skill `product-register` SHALL continuar omitindo `state` na gravação e SHALL listar `likenew` entre os valores aceitos quando o operador gravar o campo.
4. The parser Python de cadastro SHALL NOT escolher `state`.

**Independent Test**: A skill ainda manda omitir `state`, e o contrato nomeia `likenew` como Seminovo.

---

## Edge Cases

- IF a variante é `defective` THEN o sistema SHALL excluí-la de Todos e de todo filtro de estado, e SHALL NOT tratar essa variante como estoque.
- IF a única variante não defeituosa é sob encomenda e existe uma `defective` THEN o sistema SHALL manter o card de capa.
- WHEN a capa tem um único estado elegível THEN o filtro desse estado SHALL incluir a capa.
- WHEN não há variante elegível THEN o sistema SHALL NOT devolver card.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| CARD-01 | P1: Card por variante em estoque | Tasks | Done in T3 |
| CARD-02 | P1: Card por variante em estoque | Tasks | Done in T3 |
| CARD-03 | P1: Card por variante em estoque | Tasks | Done in T3 |
| CARD-04 | P1: Card por variante em estoque | Tasks | Done in T3 |
| CARD-05 | P1: Card por variante em estoque | Tasks | Done in T3 |
| CARD-06 | P1: Card por variante em estoque | Tasks | Done in T3 |
| CARD-07 | P1: Capa de sob encomenda | Tasks | Done in T3 |
| CARD-08 | P1: Capa de sob encomenda | Tasks | Done in T3 |
| CARD-09 | P1: Estado Seminovo | Tasks | Done in T1 |
| CARD-10 | P1: Estado Seminovo | Tasks | Done in T2 |
| CARD-11 | P1: Filtros da home | Tasks | Done in T3 |
| CARD-12 | P1: Filtros da home | Tasks | Done in T3 |
| CARD-13 | P1: Ordem dos cards | Tasks | Done in T3 |
| CARD-14 | P1: Ordem dos cards | Tasks | Done in T3 |
| CARD-15 | P2: Selo, título e ficha | Tasks | Pending |
| CARD-16 | P2: Selo, título e ficha | Tasks | Pending |
| CARD-17 | P2: Contrato escrito | Tasks | Contrato em T4; README em T5; skill em T6 |

**Coverage:** 17 total, 17 mapped to tasks, 0 unmapped

---

## Success Criteria

- [ ] `pnpm test` na raiz passa.
- [ ] Todos mostra o North Edge Abyss Solar como capa, título sem eixo.
- [ ] Steelflier SF741 mostra só a variante openbox disponível, com selo Openbox, e não mostra as cores sob encomenda.
- [ ] Tomi T301 mostra dois cards, títulos com o valor do eixo, na ordem do JSON.
- [ ] Seminovos fica desabilitado enquanto nenhum produto real tiver `likenew`.
- [ ] Um fixture de teste, não um produto real, mostra o selo Seminovo na home e na ficha.
