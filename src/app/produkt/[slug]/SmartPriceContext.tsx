'use client'

import { isZebraTerminalProduct } from '@/lib/zebra-terminal-pricing'

import { createContext, useContext, useMemo, useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { Product } from '@/data/products'
import type { StockInfo as StockResult } from '@/lib/ingram'
import { timeoutSignal } from '@/lib/timeout-signal'
import { activePromo } from '@/data/promos'
import { getBradyCatalogStock } from '@/lib/brady-offers'
import { getMagicardStock } from '@/lib/magicard-offer'
import { selectProductVariant } from '@/lib/product-variant-offers'
import { czyDodatekLicencji, czyNaZapytanie } from '@/lib/licencje'

interface SmartPriceState {
  /** Wybrany PN do wyświetlenia */
  displayedPn: string | undefined
  /** Cena (live lub statyczna) */
  price: number | undefined
  /** Czy to fallback (nie najtańszy globalnie, ale najtańszy dostępny) */
  isFallback: boolean
  /** Czy ładuje */
  loading: boolean
  /** Dane stockowe */
  stockData: Map<string, StockResult>
  /** Wszystkie PNy produktu */
  partNumbers: string[]
  /** Nazwa wariantu */
  variantName: string | undefined
  /** Karta albo wyświetlany wariant tylko „Zapytaj o cenę” (quoteOnly): bez ceny, stanu i koszyka */
  naZapytanie: boolean
}

const SmartPriceContext = createContext<SmartPriceState | null>(null)

export function useSmartPrice() {
  const ctx = useContext(SmartPriceContext)
  if (!ctx) throw new Error('useSmartPrice must be used within SmartPriceProvider')
  return ctx
}

export function SmartPriceProvider({
  product,
  children,
  forcedPn,
  initialStock,
}: {
  product: Product
  children: React.ReactNode
  /** Wymusza wybór konkretnego wariantu (z path URL, np. /produkt/[slug]/[size]/[pn]).
   *  Override'uje ?pn= z searchParams. Używane na statycznej stronie wariantu. */
  forcedPn?: string
  initialStock?: StockResult[]
}) {
  // ?pn=... — gdy klient przyszedł z karty konkretnego wariantu, pokazujemy TEN wariant
  const searchParams = useSearchParams()
  const urlPn = forcedPn ?? searchParams?.get('pn') ?? null

  const allVariants = useMemo(() => {
    // Zapowiedź: bez zapytania o stan i bez ceny wariantów.
    if (product.comingSoon) return []
    if (product.variants && product.variants.length > 0) {
      return product.variants
        // Wariant „na zapytanie” nie ma ceny, nawet gdy w danych zostało priceFrom.
        // Dodatek do licencji („+1 drukarka”) nie działa sam, więc trafia na koniec — cena w boksie
        // to najtańsza licencja główna, a ceny wariantów zostają bez zmian.
        .map(v => ({ partNumber: v.partNumber, price: v.quoteOnly ? null : v.priceFrom ?? null, name: v.name, staticAvailability: v.availability, dodatek: !!product.licenseDelivery && czyDodatekLicencji(v) }))
        .sort((a, b) => Number(a.dodatek) - Number(b.dodatek) || (a.price ?? Infinity) - (b.price ?? Infinity))
    }
    const pnSpec = product.specifications.find(s => s.name === 'Part Number')
    if (pnSpec) {
      return [{ partNumber: pnSpec.value, price: product.priceFrom ?? null, name: '', staticAvailability: product.availability ?? 'available' as const, dodatek: false }]
    }
    return []
  }, [product])

  const partNumbers = useMemo(() => allVariants.map(v => v.partNumber), [allVariants])
  const manualStockData = useMemo(() => {
    const rows = getMagicardStock(product) ?? getBradyCatalogStock(product)
    return rows ? new Map(rows.map(row => [row.partNumber, row])) : undefined
  }, [product])

  // Bezpośredni fetch — niezależny od globalnego batchera ProductCard
  const [fetchedStockData, setStockData] = useState<Map<string, StockResult>>(() => new Map(initialStock?.map(row => [row.partNumber, row])))
  const [fetchLoading, setLoading] = useState(initialStock === undefined && partNumbers.length > 0)
  const stockData = manualStockData ?? fetchedStockData
  const loading = manualStockData ? false : fetchLoading

  const pnKey = partNumbers.join(',')
  useEffect(() => {
    // Brak zewnętrznego API dla tej oferty: cena i stan są już w HTML z serwera.
    if (manualStockData) { setLoading(false); return }
    if (partNumbers.length === 0) { setLoading(false); return }

    let cancelled = false
    if (initialStock === undefined) setLoading(true)

    // Dziel na chunki po 12 PNow (Jarltech concurrent z limitem 4)
    const chunks: string[][] = []
    for (let i = 0; i < partNumbers.length; i += 12) {
      chunks.push(partNumbers.slice(i, i + 12))
    }

    Promise.all(
      chunks.map(chunk =>
        fetch(`/api/stock?pn=${chunk.join(',')}`, {
          signal: timeoutSignal(15000),
          cache: 'no-store',
        })
          .then(r => {
            if (!r.ok) {
              console.warn(`[SmartPrice] stock API ${r.status} for ${chunk.join(',')}`)
              return { results: [] }
            }
            return r.json()
          })
          .catch((err) => {
            console.warn('[SmartPrice] stock fetch failed:', err)
            return { results: [] }
          })
      )
    ).then(responses => {
      if (cancelled) return
      const map = new Map<string, StockResult>()
      for (const data of responses) {
        const items = data.results || []
        for (const item of items) {
          map.set(item.partNumber, item)
        }
      }
      if (process.env.NODE_ENV === 'development') {
        console.log(`[SmartPrice] Stock loaded: ${map.size} items`)
      }
      if (map.size > 0) setStockData(previous => new Map([...Array.from(previous), ...Array.from(map)]))
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })

    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pnKey, manualStockData])

  const wybor = useMemo<Omit<SmartPriceState, 'naZapytanie'>>(() => {
    // TC201 ma warianty bez ceny katalogowej. Nie pokazuj dla nich ceny
    // podstawowego modelu Wi-Fi, gdy dystrybutor nie podał ceny danego PN.
    const fallbackPrice = product.slug === 'zebra-tc201' ? undefined : product.priceFrom
    if (product.slug === 'zebra-zd421t' || isZebraTerminalProduct(product) || product.subcategoryIds?.includes('etykiety-rfid')) {
      const selected = selectProductVariant(product, Array.from(stockData.values()), urlPn)
      const selectedPn = selected?.partNumber ?? product.specifications.find(spec => spec.name === 'Part Number')?.value
      const stock = selectedPn ? stockData.get(selectedPn) : undefined
      return {
        displayedPn: selectedPn,
        price: stock?.found && stock.price && stock.price > 0 ? stock.price : undefined,
        variantName: selected?.name,
        isFallback: false, loading, stockData, partNumbers,
      }
    }
    if (allVariants.length === 0) {
      return { displayedPn: undefined, price: product.comingSoon ? undefined : product.priceFrom ?? undefined, isFallback: false, loading, stockData, partNumbers, variantName: undefined }
    }

    // ── PRIORYTET URL ?pn=... — klient wybrał konkretny wariant z karty na /serie/[slug]
    // Pokazujemy TEN wariant niezależnie od ceny/stock-u (zgodność z H1 / meta / breadcrumbs).
    const urlVariant = urlPn ? allVariants.find(v => v.partNumber === urlPn) : null
    if (urlVariant) {
      const stock = stockData.get(urlVariant.partNumber)
      const livePrice = (stock?.found && stock?.price) ? stock.price : null
      return {
        displayedPn: urlVariant.partNumber,
        price: livePrice ?? urlVariant.price ?? fallbackPrice ?? undefined,
        isFallback: false,
        loading,
        stockData,
        partNumbers,
        variantName: urlVariant.name || undefined,
      }
    }

    const anyFound = partNumbers.some(pn => stockData.get(pn)?.found)

    // Przy aktywnej promocji box ceny pokazuje wariant PROMOCYJNY (np. komplet
    // z kablem i podstawką), nie najtańszy okrojony — spójność z banerem promo.
    const preferredPn = activePromo(product.slug)?.sku

    // Podczas ładowania — pokaż najtańszy ze statyczną ceną
    if (loading) {
      const withPrice = allVariants.filter(v => v.price !== null)
      const best = (preferredPn && allVariants.find(v => v.partNumber === preferredPn)) || (withPrice.length > 0 ? withPrice[0] : allVariants[0])
      return {
        displayedPn: best.partNumber,
        price: best.price ?? fallbackPrice ?? undefined,
        isFallback: false,
        loading,
        stockData,
        partNumbers,
        variantName: best.name || undefined,
      }
    }

    // API nie znalazło żadnego PN — pokaż statyczną cenę (bez stock info)
    if (!anyFound) {
      const withPrice = allVariants.filter(v => v.price !== null)
      const best = (preferredPn && allVariants.find(v => v.partNumber === preferredPn)) || (withPrice.length > 0 ? withPrice[0] : allVariants[0])
      return {
        displayedPn: best.partNumber,
        price: best.price ?? fallbackPrice ?? undefined,
        isFallback: false,
        loading: false,
        stockData,
        partNumbers,
        variantName: best.name || undefined,
      }
    }

    // API odpowiedziało z danymi — buduj listę z cenami live
    const withLivePrices = allVariants.map(v => {
      const s = stockData.get(v.partNumber)
      // Realny sygnał dostępności: found=true LUB totalStock>0 (override Jarltech bez found).
      const liveSignal = !!s && (s.found || s.totalStock > 0)
      const livePrice = (s?.found && s?.price) ? s.price : null
      const isAvailable = liveSignal ? s!.availability === 'available' : false
      return { ...v, effectivePrice: livePrice ?? v.price, hasStock: isAvailable, apiFound: !!s?.found }
    })
    // Sortuj: warianty z ceną live PRZED wariantami ze statyczną ceną, potem po cenie
    .sort((a, b) => {
      if (a.dodatek !== b.dodatek) return a.dodatek ? 1 : -1
      if (a.apiFound && !b.apiFound) return -1
      if (!a.apiFound && b.apiFound) return 1
      return (a.effectivePrice ?? Infinity) - (b.effectivePrice ?? Infinity)
    })

    let best = withLivePrices[0]
    let isFallback = false

    const preferred = preferredPn ? withLivePrices.find(v => v.partNumber === preferredPn) : undefined
    if (preferred) {
      best = preferred
    } else if (anyFound) {
      const cheapestAvailable = withLivePrices.find(v => v.hasStock)
      if (cheapestAvailable) {
        isFallback = cheapestAvailable.partNumber !== withLivePrices[0].partNumber
        best = cheapestAvailable
      }
    }

    const stock = stockData.get(best.partNumber)
    const livePrice = (stock?.found && stock?.price) ? stock.price : null
    const price = livePrice ?? best.price ?? fallbackPrice ?? undefined

    return {
      displayedPn: best.partNumber,
      price,
      isFallback,
      loading: false,
      stockData,
      partNumbers,
      variantName: best.name || undefined,
    }
  }, [allVariants, stockData, loading, partNumbers, product, urlPn])

  const state = useMemo<SmartPriceState>(() => {
    const naZapytanie = czyNaZapytanie(product, wybor.displayedPn)
    // Karta albo wariant na zapytanie: PN zostaje (klient widzi, o co pyta), ceny nie ma.
    return naZapytanie ? { ...wybor, price: undefined, isFallback: false, naZapytanie } : { ...wybor, naZapytanie }
  }, [wybor, product])

  return (
    <SmartPriceContext.Provider value={state}>
      {children}
    </SmartPriceContext.Provider>
  )
}
