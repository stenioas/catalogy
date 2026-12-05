import { compareTitles } from '../money.ts'
import type { Listing, Product, Variant } from '../schemas/product.ts'
import {
  resolveLabels,
  variantMatchesFilterableLabel,
  type Label,
  type ResolvedOffer,
  type ResolvedCampaign,
} from './labels.ts'
import {
  effectiveAvailability,
  effectiveState,
} from './variant-condition.ts'

/**
 * Puts every variant with orderable: false at the end, preserving relative order
 * within the orderable and non-orderable groups (VAR-69).
 */
export function variantQueue(listing: Listing): Variant[] {
  const orderable: Variant[] = []
  const notOrderable: Variant[] = []
  for (const item of listing.variants) {
    if (item.orderable === false) {
      notOrderable.push(item)
    } else {
      orderable.push(item)
    }
  }
  return [...orderable, ...notOrderable]
}

/** A variant with orderable: false cannot represent a catalog card (VAR-39). */
export function canVariantRepresentCard(variant: Variant): boolean {
  return variant.orderable !== false
}

function axisOrder(listing: Listing): string[] {
  const first = listing.variants[0]
  if (first === undefined || first.axes.length === 0) {
    return []
  }
  return first.axes.map((selection) => selection.axisId)
}

function variantMatchesValueIds(
  variant: Variant,
  valueIds: string[],
  orderedAxisIds: string[],
): boolean {
  const byAxis = new Map(variant.axes.map((a) => [a.axisId, a.valueId]))
  return orderedAxisIds.every((axisId, i) => byAxis.get(axisId) === valueIds[i])
}

function parseValueIdsFromV(v: string, axisCount: number): string[] | null {
  const parts = v.split(',').map((part) => part.trim())
  if (parts.length !== axisCount || parts.some((p) => p.length === 0)) {
    return null
  }
  return parts
}

function findVariantForV(queue: Variant[], v: string, orderedAxisIds: string[]): Variant | null {
  if (orderedAxisIds.length === 0) {
    return null
  }
  const valueIds = parseValueIdsFromV(v, orderedAxisIds.length)
  if (valueIds === null) {
    return null
  }
  return queue.find((variant) => variantMatchesValueIds(variant, valueIds, orderedAxisIds)) ?? null
}

export type VariantResolutionQuery = {
  v: string | null
  state: string | null
  availability: string | null
}

const STATE_IDS = ['new', 'likenew', 'openbox', 'used', 'defective'] as const
const AVAILABILITY_IDS = ['available', 'coming_soon', 'on_order'] as const

function isState(value: string | null): value is (typeof STATE_IDS)[number] {
  return STATE_IDS.some((candidate) => candidate === value)
}

function isAvailability(value: string | null): value is (typeof AVAILABILITY_IDS)[number] {
  return AVAILABILITY_IDS.some((candidate) => candidate === value)
}

/**
 * Resolves the active variant from axes, state, and availability.
 */
export function resolveVariant(
  listing: Listing,
  input: string | null | VariantResolutionQuery,
): Variant {
  const queue = variantQueue(listing)
  const original = listing.variants
  const orderedAxisIds = axisOrder(listing)
  const query = typeof input === 'object' && input !== null
    ? input
    : { v: input, state: null, availability: null }
  const v = query.v

  const vIsEmpty = v === null || v === undefined || v.trim() === ''
  const valueIds = vIsEmpty ? null : parseValueIdsFromV(v, orderedAxisIds.length)
  if (orderedAxisIds.length > 0 && valueIds !== null) {
    let candidates = original.filter((variant) =>
      variantMatchesValueIds(variant, valueIds, orderedAxisIds),
    )
    if (candidates.length > 0) {
      if (isState(query.state)) {
        const stateMatches = candidates.filter(
          (variant) => effectiveState(variant) === query.state,
        )
        if (stateMatches.length > 0) candidates = stateMatches
      }
      if (isAvailability(query.availability)) {
        const availabilityMatches = candidates.filter(
          (variant) => effectiveAvailability(variant) === query.availability,
        )
        if (availabilityMatches.length > 0) candidates = availabilityMatches
      }
      for (const availability of AVAILABILITY_IDS) {
        const winner = candidates.find(
          (variant) => effectiveAvailability(variant) === availability,
        )
        if (winner !== undefined) return winner
      }
    }
  }

  return original.every((item) => item.orderable === false) ? original[0]! : queue[0]!
}

export const AVAILABILITY_LABEL = {
  available: 'Disponível',
  coming_soon: 'Chega em breve',
  on_order: 'Sob encomenda',
} as const

export const STATE_LABEL = {
  new: 'Novo',
  likenew: 'Seminovo',
  openbox: 'Openbox',
  used: 'Usado',
  defective: 'Com defeito',
} as const

function stateForView(listing: Listing, variant: Variant): ReturnType<typeof effectiveState> {
  const legacy = listing as Listing & { state?: ReturnType<typeof effectiveState> }
  return variant.state ?? legacy.state ?? effectiveState(variant)
}

function availabilityForView(
  listing: Listing,
  variant: Variant,
): ReturnType<typeof effectiveAvailability> {
  const legacy = listing as Listing & {
    availabilityStatus?: ReturnType<typeof effectiveAvailability>
  }
  return variant.availabilityStatus ?? legacy.availabilityStatus ?? effectiveAvailability(variant)
}

export const NO_ACTIVE_LISTING_TEXT = 'Não temos nenhum anúncio ativo.'

const STATUS_SECTION_IDS = ['available', 'coming-soon', 'on-order'] as const

type StatusSectionId = (typeof STATUS_SECTION_IDS)[number]

const SECTION_IDS = ['all', ...STATUS_SECTION_IDS] as const

export type SectionId = (typeof SECTION_IDS)[number]

export type CatalogCard = {
  slug: string
  listingId: string
  title: string
  productTitle: string
  image: string
  price?: number
  listPrice?: number
  campaign: ResolvedCampaign | null
  offers: ResolvedOffer[]
  availabilityStatus: ReturnType<typeof effectiveAvailability>
  statusLabel: string
  path: string
  state: ReturnType<typeof effectiveState>
  cover: boolean
}

type SortableCard = CatalogCard & { listingIndex: number; variantIndex: number }

function isSectionId(value: string | null): value is SectionId {
  return SECTION_IDS.some((id) => id === value)
}

type AvailabilityStatus = ReturnType<typeof effectiveAvailability>

function availabilityForSection(section: StatusSectionId): AvailabilityStatus {
  if (section === 'coming-soon') return 'coming_soon'
  if (section === 'on-order') return 'on_order'
  return 'available'
}

function legacyListingAvailability(listing: Listing): AvailabilityStatus | undefined {
  if (!Object.hasOwn(listing, 'availabilityStatus')) return undefined
  const status = (listing as { availabilityStatus?: AvailabilityStatus }).availabilityStatus
  if (status === 'available' || status === 'coming_soon' || status === 'on_order') return status
  return undefined
}

function listingMatchesAvailability(listing: Listing, status: AvailabilityStatus): boolean {
  const legacy = legacyListingAvailability(listing)
  if (legacy !== undefined) return legacy === status
  return listing.variants.some(
    (variant) => canVariantRepresentCard(variant) && effectiveAvailability(variant) === status,
  )
}

function listingInSection(listing: Listing, section: SectionId): boolean {
  if (!canGenerateCard(listing)) return false
  if (section === 'all') {
    return listingMatchesAvailability(listing, 'available')
      || listingMatchesAvailability(listing, 'coming_soon')
  }
  return listingMatchesAvailability(listing, availabilityForSection(section))
}

/** Visible listing with at least one variant that can represent a card. */
export function canGenerateCard(listing: Listing): boolean {
  return listing.enabled !== false && listing.variants.some(canVariantRepresentCard)
}

function listingsInSection(products: Product[], section: SectionId): Listing[] {
  const found: Listing[] = []
  for (const product of products) {
    for (const listing of product.listings) {
      if (listingInSection(listing, section)) found.push(listing)
    }
  }
  return found
}

export function sectionHasCards(products: Product[], section: SectionId): boolean {
  return listingsInSection(products, section).length > 0
}

export function activeSection(products: Product[], section: string | null): SectionId {
  void products
  if (isSectionId(section)) return section
  return 'all'
}

function orderablePricedVariants(listing: Listing): Variant[] {
  return listing.variants.filter(
    (variant) => variant.orderable !== false && variant.price !== undefined,
  )
}

function lowestPricedOrderableVariant(listing: Listing): Variant | null {
  let chosen: Variant | null = null
  for (const variant of orderablePricedVariants(listing)) {
    if (chosen === null || chosen.price === undefined || variant.price! < chosen.price) chosen = variant
  }
  return chosen
}

function pricesAreUniform(variants: Variant[]): boolean {
  const first = variants[0]?.price
  return first !== undefined && variants.every((variant) => variant.price === first)
}

export function listingPath(slug: string, listingId: string, valueIds: string[]): string {
  const base = `/product/${slug}/${listingId}`
  if (valueIds.length === 0) return base
  return `${base}?v=${valueIds.join(',')}`
}

function valueIdsInAxisOrder(product: Product, variant: Variant): string[] {
  if (product.axes.length === 0) return []
  return product.axes.map((axis) => {
    const selected = variant.axes.find((item) => item.axisId === axis.id)
    return selected?.valueId ?? ''
  })
}

function cardTitle(product: Product, variant: Variant): string {
  if (product.axes.length === 0) return product.title
  return pageTitle(product, variant)
}

function variantIndexInListing(listing: Listing, variant: Variant): number {
  return listing.variants.indexOf(variant)
}

function toStockVariantCard(
  product: Product,
  listing: Listing,
  variant: Variant,
  listingIndex: number,
  variantIndex: number,
  labels: Label[],
): SortableCard {
  const resolved = resolveLabels(labels, listing, variant)
  const availabilityStatus = effectiveAvailability(variant)
  const card: SortableCard = {
    slug: product.slug,
    listingId: listing.id,
    title: cardTitle(product, variant),
    productTitle: product.title,
    image: variant.mainImage,
    price: variant.price,
    campaign: resolved.campaign,
    offers: resolved.offers,
    availabilityStatus,
    statusLabel: AVAILABILITY_LABEL[availabilityStatus],
    path: variantPath(product, listing, variant),
    state: effectiveState(variant),
    cover: false,
    listingIndex,
    variantIndex,
  }
  if (variant.listPrice !== undefined) card.listPrice = variant.listPrice
  return card
}

function toCoverCard(
  product: Product,
  listing: Listing,
  listingIndex: number,
  variantIndex: number,
  state: ReturnType<typeof effectiveState>,
): SortableCard {
  return {
    slug: product.slug,
    listingId: listing.id,
    title: product.title,
    productTitle: product.title,
    image: listing.images[0] ?? '',
    campaign: null,
    offers: [],
    availabilityStatus: 'on_order',
    statusLabel: AVAILABILITY_LABEL.on_order,
    path: listingPath(product.slug, listing.id, []),
    state,
    cover: true,
    listingIndex,
    variantIndex,
  }
}

function toPricedCard(
  product: Product,
  listing: Listing,
  variant: Variant,
  listingIndex: number,
  useCover: boolean,
  labels: Label[],
): SortableCard {
  const resolved = resolveLabels(labels, listing, variant)
  const availabilityStatus = effectiveAvailability(variant)
  const legacyCover = useCover
  const card: SortableCard = {
    slug: product.slug,
    listingId: listing.id,
    title: legacyCover ? product.title : cardTitle(product, variant),
    productTitle: product.title,
    image: legacyCover ? (listing.images[0] ?? '') : variant.mainImage,
    price: variant.price,
    campaign: resolved.campaign,
    offers: resolved.offers,
    availabilityStatus,
    statusLabel: AVAILABILITY_LABEL[availabilityStatus],
    path: legacyCover
      ? listingPath(product.slug, listing.id, [])
      : variantPath(product, listing, variant),
    state: effectiveState(variant),
    cover: legacyCover,
    listingIndex,
    variantIndex: variantIndexInListing(listing, variant),
  }
  if (variant.listPrice !== undefined) card.listPrice = variant.listPrice
  return card
}

function toUnpricedCard(
  product: Product,
  listing: Listing,
  variant: Variant,
  listingIndex: number,
  labels: Label[],
): SortableCard {
  const resolved = resolveLabels(labels, listing, variant)
  const availabilityStatus = effectiveAvailability(variant)
  return {
    slug: product.slug,
    listingId: listing.id,
    title: product.title,
    productTitle: product.title,
    image: listing.images[0] ?? '',
    campaign: resolved.campaign,
    offers: resolved.offers,
    availabilityStatus,
    statusLabel: AVAILABILITY_LABEL[availabilityStatus],
    path: listingPath(product.slug, listing.id, []),
    state: effectiveState(variant),
    cover: true,
    listingIndex,
    variantIndex: variantIndexInListing(listing, variant),
  }
}

const AVAILABILITY_ORDER: Record<AvailabilityStatus, number> = {
  available: 0,
  coming_soon: 1,
  on_order: 2,
}

function compareCards(a: SortableCard, b: SortableCard): number {
  const byAvailability =
    AVAILABILITY_ORDER[a.availabilityStatus] - AVAILABILITY_ORDER[b.availabilityStatus]
  if (byAvailability !== 0) return byAvailability
  const byTitle = compareTitles(a.productTitle, b.productTitle)
  if (byTitle !== 0) return byTitle
  if (a.slug !== b.slug) return a.slug < b.slug ? -1 : 1
  if (a.listingIndex !== b.listingIndex) return a.listingIndex - b.listingIndex
  return a.variantIndex - b.variantIndex
}

function hasLegacyListingCondition(products: Product[]): boolean {
  return products.some((product) =>
    product.listings.some((listing) => 'availabilityStatus' in listing),
  )
}

function legacyPricedCard(
  product: Product,
  listing: Listing,
  variant: Variant,
  listingIndex: number,
  useCover: boolean,
  labels: Label[],
): SortableCard {
  const legacy = listing as Listing & {
    availabilityStatus: ReturnType<typeof effectiveAvailability>
  }
  return {
    ...toPricedCard(product, listing, variant, listingIndex, useCover, labels),
    availabilityStatus: legacy.availabilityStatus,
    statusLabel: AVAILABILITY_LABEL[legacy.availabilityStatus],
  }
}

function legacyOnOrderCard(
  product: Product,
  listing: Listing,
  variant: Variant,
  listingIndex: number,
  _labels: Label[],
): SortableCard {
  const legacy = listing as Listing & {
    availabilityStatus: ReturnType<typeof effectiveAvailability>
  }
  return {
    slug: product.slug,
    listingId: listing.id,
    title: product.title,
    productTitle: product.title,
    image: listing.images[0] ?? '',
    campaign: null,
    offers: [],
    availabilityStatus: legacy.availabilityStatus,
    statusLabel: AVAILABILITY_LABEL[legacy.availabilityStatus],
    path: listingPath(product.slug, listing.id, []),
    state: effectiveState(variant),
    cover: true,
    listingIndex,
    variantIndex: variantIndexInListing(listing, variant),
  }
}

function legacyHomeCards(
  products: Product[],
  section: string | null,
  labels: Label[],
): CatalogCard[] {
  const resolved = activeSection(products, section)
  const cards: SortableCard[] = []
  for (const product of products) {
    product.listings.forEach((listing, listingIndex) => {
      if (!listingInSection(listing, resolved)) return
      const legacy = listing as Listing & {
        availabilityStatus: ReturnType<typeof effectiveAvailability>
      }
      if (legacy.availabilityStatus === 'on_order') {
        const variant = lowestPricedOrderableVariant(listing) ?? listing.variants[0]!
        cards.push(legacyOnOrderCard(product, listing, variant, listingIndex, labels))
        return
      }
      const variant = lowestPricedOrderableVariant(listing)
      if (variant === null) return
      cards.push(
        legacyPricedCard(
          product,
          listing,
          variant,
          listingIndex,
          pricesAreUniform(orderablePricedVariants(listing)),
          labels,
        ),
      )
    })
  }
  cards.sort(compareCards)
  return cards.map(({ listingIndex: _listingIndex, variantIndex: _variantIndex, ...card }) => card)
}

function isEligibleCatalogVariant(variant: Variant): boolean {
  return canVariantRepresentCard(variant) && effectiveState(variant) !== 'defective'
}

function stockVariantsForListing(listing: Listing): Variant[] {
  return listing.variants.filter(
    (variant) =>
      isEligibleCatalogVariant(variant) &&
      (effectiveAvailability(variant) === 'available' ||
        effectiveAvailability(variant) === 'coming_soon'),
  )
}

function eligibleVariantsForListing(listing: Listing): Variant[] {
  return listing.variants.filter(isEligibleCatalogVariant)
}

function isStateFilter(filter: FilterId): filter is 'new' | 'likenew' | 'openbox' | 'used' {
  return filter === 'new' || filter === 'likenew' || filter === 'openbox' || filter === 'used'
}

function coverMatchesStateFilter(listing: Listing, filter: FilterId): boolean {
  if (filter === 'all' || filter === 'female' || filter === 'male') return true
  if (!isStateFilter(filter)) return false
  const eligible = eligibleVariantsForListing(listing)
  if (eligible.length === 0) return false
  const states = eligible.map((variant) => effectiveState(variant))
  const first = states[0]!
  if (!states.every((state) => state === first)) return false
  return first === filter
}

function coverMatchesLabelFilter(
  listing: Listing,
  filter: string,
  labels: Label[],
): boolean {
  if (!isFilterableLabelId(filter, labels)) return false
  return eligibleVariantsForListing(listing).some((variant) =>
    variantMatchesFilterableLabel(labels, listing, variant, filter),
  )
}

function coverStateForListing(listing: Listing): ReturnType<typeof effectiveState> {
  const eligible = eligibleVariantsForListing(listing)
  return eligible[0] !== undefined ? effectiveState(eligible[0]) : 'new'
}

const FIXED_FILTER_IDS = ['all', 'female', 'male', 'new', 'likenew', 'openbox', 'used'] as const

type FixedFilterId = (typeof FIXED_FILTER_IDS)[number]

export type FilterId = FixedFilterId | (string & {})

function isFixedFilterId(value: string): value is FixedFilterId {
  return FIXED_FILTER_IDS.some((candidate) => candidate === value)
}

function isFilterableLabelId(filter: string, labels: Label[]): boolean {
  return labels.some(
    (label) => label.id === filter && label.enabled && label.filterable,
  )
}

export function activeFilter(filter: string | null, labels: Label[] = []): FilterId {
  if (filter === null || filter === 'all') return 'all'
  if (isFixedFilterId(filter) && filter !== 'all') return filter
  if (isFilterableLabelId(filter, labels)) return filter
  return 'all'
}

function variantMatchesResolvedLabel(
  listing: Listing,
  variant: Variant,
  filter: string,
  labels: Label[],
): boolean {
  const resolved = resolveLabels(labels, listing, variant)
  const label = labels.find((item) => item.id === filter)
  if (label?.type === 'campaign') {
    return resolved.campaign?.id === filter
  }
  if (label?.type === 'offer') {
    return resolved.offers.some((offer) => offer.id === filter)
  }
  return false
}

function variantMatchesFilter(
  listing: Listing,
  variant: Variant,
  filter: FilterId,
  labels: Label[],
): boolean {
  if (!canVariantRepresentCard(variant)) return false
  if (isStateFilter(filter)) {
    return effectiveState(variant) === filter
  }
  if (isFilterableLabelId(filter, labels)) {
    return variantMatchesResolvedLabel(listing, variant, filter, labels)
  }
  return true
}

function productMatchesFilter(product: Product, filter: FilterId): boolean {
  if (filter === 'female') {
    return product.audience === 'female' || product.audience === 'unisex'
  }
  if (filter === 'male') {
    return product.audience === 'male' || product.audience === 'unisex'
  }
  return true
}

export function homeCards(
  products: Product[],
  filter: string | null,
  labels: Label[],
): CatalogCard[] {
  if (
    hasLegacyListingCondition(products) &&
    (filter === null || filter === 'all' || isSectionId(filter))
  ) {
    return legacyHomeCards(products, filter, labels)
  }
  const resolved = activeFilter(filter, labels)
  const cards: SortableCard[] = []
  for (const product of products) {
    if (!productMatchesFilter(product, resolved)) continue
    product.listings.forEach((listing, listingIndex) => {
      if (!canGenerateCard(listing)) return
      const stock = stockVariantsForListing(listing)
      if (stock.length > 0) {
        stock.forEach((variant, variantIndex) => {
          if (!variantMatchesFilter(listing, variant, resolved, labels)) return
          cards.push(
            toStockVariantCard(product, listing, variant, listingIndex, variantIndex, labels),
          )
        })
        return
      }
      const eligible = eligibleVariantsForListing(listing)
      if (eligible.length === 0) return
      if (!eligible.some((variant) => effectiveAvailability(variant) === 'on_order')) return
      if (isFilterableLabelId(resolved, labels)) {
        if (!coverMatchesLabelFilter(listing, resolved, labels)) return
        cards.push(
          toCoverCard(
            product,
            listing,
            listingIndex,
            0,
            coverStateForListing(listing),
          ),
        )
        return
      }
      if (!coverMatchesStateFilter(listing, resolved)) return
      cards.push(
        toCoverCard(product, listing, listingIndex, 0, coverStateForListing(listing)),
      )
    })
  }
  cards.sort(compareCards)
  return cards.map(({ listingIndex: _listingIndex, variantIndex: _variantIndex, ...card }) => card)
}

export function filterHasCards(
  products: Product[],
  filter: FilterId,
  labels: Label[],
): boolean {
  return homeCards(products, filter, labels).length > 0
}

export const MISSING_LISTING_TEXT = 'Este relógio não está no catálogo.'

export type ListingSelectorOption = {
  valueId: string
  value: string
  disabled: boolean
  /** true when a valid combination exists but the target variant is not orderable (Indisponível) */
  unavailable: boolean
  v: string | null
  state?: ReturnType<typeof effectiveState>
  availability?: ReturnType<typeof effectiveAvailability>
  imageFile?: string
}

export type ListingSelector = {
  axisId: string
  label: string
  presentation: 'image' | 'text'
  options: ListingSelectorOption[]
}

export type OpenListingView = {
  missing: false
  listingId: string
  title: string
  state: ReturnType<typeof effectiveState>
  availability: ReturnType<typeof effectiveAvailability>
  stateLabel: string
  availabilityLabel: string
  price?: number
  listPrice?: number
  observations?: string
  campaign: ResolvedCampaign | null
  offers: ResolvedOffer[]
  availabilityStatus: ReturnType<typeof effectiveAvailability>
  description?: string
  productSpecifications: NonNullable<Product['specifications']>
  listingSpecifications: NonNullable<Listing['specifications']>
  images: string[]
  imageIndex: number
  selectors: ListingSelector[]
}

export type ListingView = { missing: true } | OpenListingView

function firstListingForSlug(product: Product): Listing | null {
  for (const section of STATUS_SECTION_IDS) {
    const status = availabilityForSection(section)
    for (const listing of product.listings) {
      if (listingMatchesAvailability(listing, status) && canGenerateCard(listing)) return listing
    }
  }
  return null
}

function axisQuery(product: Product, variant: Variant): string | null {
  const ids = valueIdsInAxisOrder(product, variant)
  if (ids.length === 0) return null
  return ids.join(',')
}

export type VariantQuery = {
  v: string | null
  state?: ReturnType<typeof effectiveState>
  availability?: ReturnType<typeof effectiveAvailability>
}

function variantPath(product: Product, listing: Listing, variant: Variant): string {
  const query = variantQuery(product, variant)
  const params = new URLSearchParams()
  if (query.v !== null) params.set('v', query.v)
  if (query.state !== undefined) params.set('state', query.state)
  if (query.availability !== undefined) params.set('availability', query.availability)
  const queryString = params.toString().replace(/%2C/gi, ',')
  return `/product/${product.slug}/${listing.id}${queryString === '' ? '' : `?${queryString}`}`
}

export function variantQuery(product: Product, variant: Variant): VariantQuery {
  return { v: axisQuery(product, variant) }
}

function variantContains(variant: Variant, axisId: string, valueId: string): boolean {
  return variant.axes.some((item) => item.axisId === axisId && item.valueId === valueId)
}

function compatibleWithOtherAxes(variant: Variant, active: Variant, axisId: string): boolean {
  return active.axes.every((selection) => {
    if (selection.axisId === axisId) return true
    return variantContains(variant, selection.axisId, selection.valueId)
  })
}

function selectorsFor(
  product: Product,
  listing: Listing,
  active: Variant,
): ListingSelector[] {
  const queue = variantQueue(listing)
  const axes = product.axes.flatMap((axis) => {
    const presentation = axis.presentation ?? 'text'
    const options = axis.values.flatMap((axisValue) => {
      const landing = queue.find((variant) => variantContains(variant, axis.id, axisValue.id))
      if (landing === undefined) return []
      const possible = listing.variants.some(
        (variant) =>
          variantContains(variant, axis.id, axisValue.id) &&
          compatibleWithOtherAxes(variant, active, axis.id),
      )
      const unavailable = possible && landing.orderable === false
      const option: ListingSelectorOption = {
        valueId: axisValue.id,
        value: axisValue.value,
        disabled: !possible,
        unavailable,
        v: possible ? axisQuery(product, landing) : null,
      }
      if (presentation === 'image') option.imageFile = landing.mainImage
      return [option]
    })
    if (options.length === 0) return []
    return [
      {
        axisId: axis.id,
        label: axis.label,
        presentation,
        options,
      },
    ]
  })
  return axes
}

function pageTitle(product: Product, variant: Variant): string {
  const parts = [product.title]
  for (const axis of product.axes) {
    const selectedId = variant.axes.find((item) => item.axisId === axis.id)?.valueId
    const axisValue = axis.values.find((item) => item.id === selectedId)
    if (axisValue !== undefined) parts.push(axisValue.alias ?? axisValue.value)
  }
  return parts.join(' ')
}

/**
 * WhatsApp share sentence and absolute URL for a listing variant (VAR-74, VAR-80, VAR-81).
 * Uses the same page title, state label and availability line as the listing page (VAR-50).
 */
export function shareMessage(
  product: Product,
  listing: Listing,
  variant: Variant,
  origin: string,
): string {
  const title = pageTitle(product, variant)
  const stateLabel = STATE_LABEL[stateForView(listing, variant)]
  const availability = availabilityForView(listing, variant)
  const availabilityLabel =
    variant.orderable === false ? 'Indisponível' : AVAILABILITY_LABEL[availability]
  const query = variantQuery(product, variant)
  const params = new URLSearchParams()
  if (query.v !== null) params.set('v', query.v)
  if (query.state !== undefined) params.set('state', query.state)
  if (query.availability !== undefined) params.set('availability', query.availability)
  const queryString = params.toString().replace(/%2C/gi, ',')
  const path = `/product/${product.slug}/${listing.id}${queryString === '' ? '' : `?${queryString}`}`
  const base = origin.replace(/\/$/, '')
  return `Olá, tenho interesse no ${title}. ${stateLabel}, ${availabilityLabel}. ${base}${path}`
}

function openListing(
  product: Product,
  listing: Listing,
  query: string | null | VariantResolutionQuery,
  labels: Label[],
): OpenListingView {
  const variant = resolveVariant(listing, query)
  const availability = availabilityForView(listing, variant)
  const resolved = resolveLabels(labels, listing, variant)
  const requestedV = typeof query === 'string' ? query : query?.v
  const view: OpenListingView = {
    missing: false,
    listingId: listing.id,
    title: pageTitle(product, variant),
    state: stateForView(listing, variant),
    availability,
    stateLabel: STATE_LABEL[stateForView(listing, variant)],
    availabilityLabel:
      variant.orderable === false ? 'Indisponível' : AVAILABILITY_LABEL[availability],
    campaign: resolved.campaign,
    offers: resolved.offers,
    availabilityStatus: availability,
    productSpecifications: product.specifications ?? [],
    listingSpecifications: listing.specifications ?? [],
    images: listing.images,
    imageIndex:
      requestedV === null || requestedV === undefined || requestedV.trim() === ''
        ? 0
        : listing.images.indexOf(variant.mainImage),
    selectors: selectorsFor(product, listing, variant),
  }
  if (product.description !== undefined) view.description = product.description
  if (variant.price !== undefined) view.price = variant.price
  if (variant.listPrice !== undefined) view.listPrice = variant.listPrice
  if (variant.observations !== undefined) view.observations = variant.observations
  return view
}

export function listingByPath(
  products: Product[],
  slug: string,
  listingId: string | null,
  query: string | null | VariantResolutionQuery,
  labels: Label[],
): ListingView {
  const product = products.find((item) => item.slug === slug)
  if (product === undefined) return { missing: true }

  if (listingId === null) {
    const listing = firstListingForSlug(product)
    if (listing === null) return { missing: true }
    return openListing(product, listing, query, labels)
  }

  const listing = product.listings.find((item) => item.id === listingId)
  if (listing === undefined || listing.enabled === false) return { missing: true }
  if (listing.variants.length === 0) return { missing: true }
  return openListing(product, listing, query, labels)
}

export function homeEmptyText(products: Product[], section: string | null): string | null {
  const resolved = activeSection(products, section)
  if (listingsInSection(products, resolved).length > 0) return null
  const anyCard = STATUS_SECTION_IDS.some(
    (candidate) => listingsInSection(products, candidate).length > 0,
  )
  if (!anyCard) return NO_ACTIVE_LISTING_TEXT
  return null
}
