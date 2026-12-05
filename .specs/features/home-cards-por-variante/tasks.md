# Home: um card por variante e estado Seminovo — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/home-cards-por-variante/design.md`
**Status**: Draft

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: none - strong defaults applied. Floor from existing tests: `shared/src/schemas/product.test.ts`, `shared/src/catalog/variant-condition.test.ts`, `shared/src/catalog/listings.test.ts`, `client/src/routes/catalog-page.test.tsx`, `client/src/components/catalog/watch-card.test.tsx`, `client/src/routes/watch-page.test.tsx`. Runner: Vitest, colocated `*.test.ts` / `*.test.tsx`. Commands from the root `package.json` and the package scripts. No lint script and no coverage threshold.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Schema da variante | unit | Aceita `likenew` e rejeita valor fora da lista | `shared/src/schemas/product.test.ts` | `pnpm --filter @catalogo/shared test` |
| Estado efetivo | unit | Ausente vale `new`; `likenew` passa | `shared/src/catalog/variant-condition.test.ts` | `pnpm --filter @catalogo/shared test` |
| homeCards, filtros e ordem | unit | 1:1 com CARD-01 a CARD-14 e os edge cases da spec | `shared/src/catalog/listings.test.ts` | `pnpm --filter @catalogo/shared test` |
| Pílulas e grade | unit | Pílula Seminovos, query `likenew`, pílula vazia desabilitada, chave do `<li>` | `client/src/routes/catalog-page.test.tsx` | `pnpm --filter client test` |
| Card da home | unit | Selo, ausência de selo, `line-clamp-2`, ofertas acima | `client/src/components/catalog/watch-card.test.tsx` | `pnpm --filter client test` |
| Ficha | unit | Seminovo laranja com PackageOpen; Novo verde com PackageCheck | `client/src/routes/watch-page.test.tsx` | `pnpm --filter client test` |
| Docs e skill | none | Gate de leitura: o texto contém o valor e o rótulo | `docs/contrato-relogio.md`, `README.md`, `.agents/skills/product-register/SKILL.md` | build gate only |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Tarefa com teste unitário de um pacote | `pnpm --filter @catalogo/shared test` ou `pnpm --filter client test`, o do pacote da tarefa |
| Full | Tarefa que cruza shared e client | `pnpm test` |
| Build | Fim de fase, ou tarefa só de texto | `pnpm test` |

---

## Execution Plan

Fases em ordem. Dentro da fase, uma tarefa por vez.

### Phase 1: Contrato e cards

T1, depois T2, depois T3.

### Phase 2: Texto

T4, depois T5, depois T6.

### Phase 3: Home e ficha

T7, depois T8, depois T9.

---

## Task Breakdown

### T1: Aceitar likenew no schema

**Status**: done

**What**: O enum da variante aceita `likenew` e rejeita valor fora da lista.
**Where**: `shared/src/schemas/product.ts`
**Depends on**: None
**Reuses**: `VariantSchema` em `shared/src/schemas/product.ts`
**Requirement**: CARD-09

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] O enum está na ordem `new`, `likenew`, `openbox`, `used`, `defective`
- [ ] `shared/src/schemas/product.test.ts` espera `likenew` aceito e um valor fora da lista rejeitado
- [ ] Gate: `pnpm --filter @catalogo/shared test`
- [ ] A suíte shared não perde teste

**Tests**: unit
**Gate**: quick

**Commit**: `feat(catalog): accept likenew variant state`

---

### T2: Incluir likenew no estado efetivo

**Status**: done

**What**: A união de `effectiveState` inclui `likenew`. Ausente continua `new`.
**Where**: `shared/src/catalog/variant-condition.ts`
**Depends on**: T1
**Reuses**: `effectiveState` em `shared/src/catalog/variant-condition.ts`
**Requirement**: CARD-10

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] O tipo local da variante inclui `likenew`
- [ ] `shared/src/catalog/variant-condition.test.ts` espera ausência `new` e `likenew` devolvido
- [ ] Gate: `pnpm --filter @catalogo/shared test`
- [ ] A suíte shared não perde teste

**Tests**: unit
**Gate**: quick

**Commit**: `feat(catalog): include likenew in effective state`

---

### T3: Emitir um card por variante de estoque

**Status**: done

**What**: `homeCards` emite um card por variante de estoque ou uma capa, filtra, ordena por `productTitle` e preserva o caminho legado.
**Where**: `shared/src/catalog/listings.ts`
**Depends on**: T2
**Reuses**: `pageTitle`, `compareTitles`, `legacyHomeCards`, `activeFilter`
**Requirement**: CARD-01, CARD-02, CARD-03, CARD-04, CARD-05, CARD-06, CARD-07, CARD-08, CARD-11, CARD-12, CARD-13, CARD-14

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] `STATE_LABEL.likenew` é `Seminovo`
- [ ] `STATE_IDS` e `FIXED_FILTER_IDS` incluem `likenew` na ordem da spec
- [ ] `CatalogCard` tem `productTitle`, `state` e `cover`
- [ ] Duas variantes `available` geram dois cards com preço, `mainImage`, `pageTitle` e `?v=`
- [ ] Anúncio só `on_order` gera uma capa sem `?v=`, sem preço, sem campanha e sem ofertas
- [ ] Uma `available` ou `coming_soon` esconde as irmãs `on_order`
- [ ] `defective` não aparece em Todos nem em filtro de estado, e não suprime a capa sozinho
- [ ] Filtro `likenew` lista só esse estado
- [ ] Capa de estado único entra no filtro desse estado
- [ ] Capa de estados misturados entra em Todos e no gênero, e sai de `new`, `likenew`, `openbox` e `used`
- [ ] Filtro de oferta em anúncio só de encomenda devolve uma capa quando alguma variante elegível casa, e omite o anúncio quando nenhuma casa
- [ ] A ordem é disponibilidade, título do produto, slug, posição do anúncio, posição da variante
- [ ] Fixture com `availabilityStatus` no anúncio continua com um card
- [ ] Expectativas modernas que exigiam um card pelo menor preço passam a exigir a regra nova, sem apagar teste
- [ ] Gate: `pnpm --filter @catalogo/shared test`
- [ ] A suíte shared não perde teste

**Tests**: unit
**Gate**: quick

**Commit**: `feat(catalog): emit one home card per stock variant`

---

### T4: Citar likenew no contrato

**Status**: done

**What**: O contrato do relógio lista `likenew` e o rótulo Seminovo.
**Where**: `docs/contrato-relogio.md`
**Depends on**: T3
**Reuses**: a tabela de `state` já existente
**Requirement**: CARD-17

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] A tabela de `state` inclui `likenew`
- [ ] O texto diz que o rótulo é Seminovo
- [ ] Nenhum `product.json` é editado
- [ ] Gate: `pnpm test`

**Tests**: none
**Gate**: build

**Commit**: `docs(catalog): document likenew as seminovo`

---

### T5: Atualizar a vitrine no README

**Status**: done

**What**: O README descreve um card por variante em estoque, a capa e a pílula Seminovos.
**Where**: `README.md`
**Depends on**: T4
**Reuses**: a seção atual da vitrine
**Requirement**: CARD-17

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] O texto não diz mais que o card com preço usa o menor `price`
- [ ] O texto descreve capa sem eixo e sem `?v=`
- [ ] A ordem das pílulas inclui Seminovos entre Novos e Openbox
- [ ] A query `filter` inclui `likenew`
- [ ] Gate: `pnpm test`

**Tests**: none
**Gate**: build

**Commit**: `docs(catalog): describe variant home cards`

---

### T6: Listar likenew na skill de cadastro

**Status**: done

**What**: A skill continua omitindo `state` e passa a listar `likenew` como valor aceito se o operador gravar o campo.
**Where**: `.agents/skills/product-register/SKILL.md`
**Depends on**: T5
**Reuses**: o parágrafo da variante que já diz que a leitura ausente vale `new`
**Requirement**: CARD-17

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] O texto lista `new`, `likenew`, `openbox`, `used`, `defective`
- [ ] O fluxo ainda omite `state` na gravação
- [ ] O parser Python não ganha escolha de estado
- [ ] Gate: `pnpm test`

**Tests**: none
**Gate**: build

**Commit**: `docs(catalog): list likenew in product register`

---

### T7: Pílula Seminovos e chave do card

**Status**: done

**What**: A home mostra Seminovos entre Novos e Openbox e distingue o `<li>` de cada variante.
**Where**: `client/src/routes/catalog-page.tsx`
**Depends on**: T3
**Reuses**: `buildFilterPills`, `filterHasCards`
**Requirement**: CARD-12, CARD-15, CARD-16

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] `FIXED_FILTERS` tem Seminovos entre Novos e Openbox
- [ ] `?filter=likenew` marca essa pílula
- [ ] Pílula sem card fica desabilitada, inclusive Seminovos quando não há `likenew`
- [ ] A chave do `<li>` distingue duas variantes do mesmo anúncio
- [ ] `HOME_CARD_BODY_PX` é 158
- [ ] `client/src/routes/catalog-page.test.tsx` cobre pílula, query e chave
- [ ] Gate: `pnpm --filter client test`
- [ ] A suíte client não perde teste

**Tests**: unit
**Gate**: quick

**Commit**: `feat(client): add seminovo filter pill`

---

### T8: Selo de estado no card

**Status**: done

**What**: O card mostra selo de Seminovo, Openbox e Usado acima do título, e o título usa duas linhas.
**Where**: `client/src/components/catalog/watch-card.tsx`
**Depends on**: T7, T2
**Reuses**: `attentionPillClassName`, `STATE_LABEL`, a fileira de ofertas
**Requirement**: CARD-15

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Card `new` disponível não mostra selo de estado nem selo Disponível
- [ ] Card `likenew`, `openbox` e `used` mostra o selo acima do título, com PackageOpen nos dois primeiros
- [ ] Chega em breve fica ao lado do selo de estado
- [ ] Capa não mostra selo de estado
- [ ] Ofertas ficam acima dos selos
- [ ] O título tem `line-clamp-2` e não tem `line-clamp-1`
- [ ] O selo de estado usa laranja, `text-xs` e canto de 4px
- [ ] `client/src/components/catalog/watch-card.test.tsx` cobre esses casos
- [ ] Gate: `pnpm --filter client test`
- [ ] A suíte client não perde teste

**Tests**: unit
**Gate**: quick

**Commit**: `feat(client): show condition badge on home cards`

---

### T9: Seminovo na ficha

**Status**: done

**What**: A ficha mostra Seminovo em laranja com PackageOpen e mantém Novo verde.
**Where**: `client/src/components/catalog/product-badges.tsx`
**Depends on**: T8, T3
**Reuses**: `statePillClassName`, `ProductConditionLine`
**Requirement**: CARD-16

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] `stateIcons.likenew` é PackageOpen
- [ ] Estado diferente de `new` continua laranja, inclusive `likenew`
- [ ] Novo continua verde com PackageCheck
- [ ] A ficha ainda renderiza Novo
- [ ] `client/src/routes/watch-page.test.tsx` cobre Seminovo
- [ ] Gate: `pnpm test`
- [ ] Nenhuma suíte perde teste

**Tests**: unit
**Gate**: build

**Commit**: `feat(client): show seminovo on the product page`

---

## Phase Execution Map

```
T1 -> T2 -> T3 -> T4 -> T5 -> T6
T3 -> T7 -> T8 -> T9
T2 -> T8
T3 -> T9
```

Execução estritamente sequencial. Nove tarefas. Dois lotes de fases inteiras: Phase 1 + Phase 2 (T1–T6) e, depois, Phase 3 (T7–T9).

---

## Task Granularity Check

| Task | Scope | Status |
| --- | --- | --- |
| T1: Aceitar likenew no schema | 1 enum | ✅ Granular |
| T2: Incluir likenew no estado efetivo | 1 função | ✅ Granular |
| T3: Emitir um card por variante de estoque | 1 função, `homeCards` | ✅ Granular |
| T4: Citar likenew no contrato | 1 arquivo | ✅ Granular |
| T5: Atualizar a vitrine no README | 1 arquivo | ✅ Granular |
| T6: Listar likenew na skill de cadastro | 1 arquivo | ✅ Granular |
| T7: Pílula Seminovos e chave do card | 1 página | ✅ Granular |
| T8: Selo de estado no card | 1 componente | ✅ Granular |
| T9: Seminovo na ficha | 1 componente | ✅ Granular |

---

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| --- | --- | --- | --- |
| T1 | None | sem seta de entrada | ✅ Match |
| T2 | T1 | T1 -> T2 | ✅ Match |
| T3 | T2 | T2 -> T3 | ✅ Match |
| T4 | T3 | T3 -> T4 | ✅ Match |
| T5 | T4 | T4 -> T5 | ✅ Match |
| T6 | T5 | T5 -> T6 | ✅ Match |
| T7 | T3 | T3 -> T7 | ✅ Match |
| T8 | T7, T2 | T7 -> T8 e T2 -> T8 | ✅ Match |
| T9 | T8, T3 | T8 -> T9 e T3 -> T9 | ✅ Match |

---

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| --- | --- | --- | --- | --- |
| T1: Aceitar likenew no schema | Schema da variante | unit | unit | ✅ OK |
| T2: Incluir likenew no estado efetivo | Estado efetivo | unit | unit | ✅ OK |
| T3: Emitir um card por variante de estoque | homeCards, filtros e ordem | unit | unit | ✅ OK |
| T4: Citar likenew no contrato | Docs e skill | none | none | ✅ OK |
| T5: Atualizar a vitrine no README | Docs e skill | none | none | ✅ OK |
| T6: Listar likenew na skill de cadastro | Docs e skill | none | none | ✅ OK |
| T7: Pílula Seminovos e chave do card | Pílulas e grade | unit | unit | ✅ OK |
| T8: Selo de estado no card | Card da home | unit | unit | ✅ OK |
| T9: Seminovo na ficha | Ficha | unit | unit | ✅ OK |
