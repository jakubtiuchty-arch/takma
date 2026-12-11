import * as prices from '../data/brady-sale-prices.json'
import type { Product } from '../data/products'
import type { StockInfo } from './ingram'

/** Wyłącznie zatwierdzone ceny sprzedaży. Koszty i rabaty pozostają poza katalogiem. */
export interface BradySaleOffer {
  priceNetto: number
  delivery: '7-14' | '30' | 'over30'
}

const offers = prices as Record<string, BradySaleOffer>
const normalize = (pn: string) => pn.trim().replace(/\s+/g, ' ').toUpperCase()

export function getBradyOffer(partNumber: string): BradySaleOffer | undefined {
  const offer = offers[normalize(partNumber)]
  return offer && Number.isFinite(offer.priceNetto) && offer.priceNetto > 0
    && ['7-14', '30', 'over30'].includes(offer.delivery) ? offer : undefined
}

export function bradyDeliveryText(offer: BradySaleOffer): string {
  const days = offer.delivery === '7-14' ? '7–14 dni' : offer.delivery === '30' ? '30 dni' : 'ponad 30 dni'
  return `Dostępny — termin realizacji ${days}`
}

export function getBradyStock(partNumber: string): StockInfo | undefined {
  const offer = getBradyOffer(partNumber)
  if (!offer) return undefined
  return {
    partNumber,
    found: true,
    price: offer.priceNetto,
    priceBrutto: Math.round(offer.priceNetto * 123) / 100,
    stockPL: 0,
    stockDE: 0,
    inDelivery: 0,
    totalStock: 0,
    availability: 'available',
    supplierOrder: true,
    deliveryText: bradyDeliveryText(offer),
    lastSync: '2026-12-11T00:00:00.000Z',
  }
}

/** Cena od i quoteOnly wynikają z tego samego zestawu ofert co API i koszyk. */
export function withBradyOffers<T extends Product>(product: T): T {
  if (product.manufacturerId !== 'brady' || product.comingSoon) return product
  if (product.variants?.length) {
    const priced = product.variants.filter(v => getBradyOffer(v.partNumber))
    if (!priced.length) return product
    return {
      ...product,
      quoteOnly: false,
      priceFrom: Math.min(...priced.map(v => getBradyOffer(v.partNumber)!.priceNetto)),
      availability: 'available',
      variants: product.variants.map(v => {
        const offer = getBradyOffer(v.partNumber)
        return offer
          ? { ...v, priceFrom: offer.priceNetto, availability: 'available' as const, quoteOnly: false }
          : { ...v, priceFrom: undefined, availability: 'unavailable' as const, quoteOnly: true }
      }),
    }
  }
  const pn = product.specifications.find(s => s.name === 'Part Number')?.value
  const offer = pn ? getBradyOffer(pn) : undefined
  return offer ? { ...product, priceFrom: offer.priceNetto, quoteOnly: false, availability: 'available' } : product
}

/** Oferta dostawcy nie jest stanem magazynowym. Także pierwszy HTML pokazuje ten termin. */
export function getBradyCatalogStock(product: Product | undefined): StockInfo[] | undefined {
  if (product?.manufacturerId !== 'brady') return undefined
  const pns = product.variants?.length
    ? product.variants.map(v => v.partNumber)
    : [product.specifications.find(s => s.name === 'Part Number')?.value].filter((pn): pn is string => !!pn)
  if (!pns.some(pn => getBradyOffer(pn))) return undefined
  return pns.map(partNumber => getBradyStock(partNumber) ?? {
    partNumber, found: false, stockPL: 0, stockDE: 0, inDelivery: 0, totalStock: 0,
    availability: 'unavailable', deliveryText: 'Cena na zapytanie', lastSync: '2026-12-11T00:00:00.000Z',
  })
}
