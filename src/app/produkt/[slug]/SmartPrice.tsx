'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { SHIPPING_COST_NETTO, FREE_SHIPPING_FROM_NETTO, isFreeShipping } from '@/lib/shipping'
import { createPortal } from 'react-dom'
import { Product } from '@/data/products'
import { useSmartPrice } from './SmartPriceContext'
import { useCartStore } from '@/store/cartStore'
import { ribbonCartonQty } from '@/data/ribbon-carton-qty'
import { labelCartonQty } from '@/data/label-carton-qty'
import { rolekWKartonieSatoKlient, liczbaKartonow } from '@/lib/sato-karton-klient'
import { Button } from '@/components/ui'
import { PlusIcon, CheckIcon, ShoppingCartIcon } from '@/components/ui/Icons'
import { czyLicencjaElektroniczna, LICENCJA_DOSTAWA } from '@/lib/licencje'

interface SmartPriceProps {
  product: Product
  /** Badge dostępności — renderowany w prawym górnym rogu boksu ceny (zamiast osobnego wiersza nad boksem) */
  badge?: React.ReactNode
}

/** Kategorie urządzeń — tooltip "oferta projektowa" wyświetlany tylko dla nich */
const DEVICE_CATEGORIES = new Set([
  'drukarki-etykiet', 'drukarki-kart', 'drukarki-opasek',
  'terminale-mobilne', 'skanery-kodow-kreskowych', 'tablety-przemyslowe', 'laptopy-przemyslowe',
])

export default function SmartPrice({ product, badge }: SmartPriceProps) {
  const { displayedPn, price, loading, variantName, stockData, naZapytanie } = useSmartPrice()
  const { addItem, updateQuantity, isInCart, openDrawer, getItem } = useCartStore()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  // Bezpłatne oprogramowanie — zamiast ceny: informacja o wersji i pliku (przycisk „Pobierz” jest w CTA poniżej)
  if (product.download) {
    const d = product.download
    return (
      <div className="relative z-[1] bg-gray-100 shadow-sm rounded-xl p-4 sm:p-6 mb-6">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl sm:text-3xl font-bold text-gray-900">Bezpłatny</span>
        </div>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-gray-500">Wersja</dt>
          <dd className="text-gray-900 font-medium">{d.version}</dd>
          <dt className="text-gray-500">System</dt>
          <dd className="text-gray-900">{d.os}</dd>
        </dl>
      </div>
    )
  }

  // Brak wariantów i brak PNa → "Cena na zapytanie"
  if (!displayedPn && !product.priceFrom) {
    return (
      <div className="relative z-[1] bg-gray-100 shadow-sm rounded-xl p-4 sm:p-6 mb-6">
        {badge && <div className="absolute top-4 right-4 sm:top-5 sm:right-5">{badge}</div>}
        <p className="text-lg text-gray-600">Cena na zapytanie</p>
      </div>
    )
  }

  // Stock info z kontekstu — zero osobnych fetchów
  const stock = displayedPn ? stockData.get(displayedPn) : undefined
  // Pozycja na zapytanie nie pokazuje stanu: o dostępności informujemy w odpowiedzi na zapytanie.
  const hasStockData = !loading && stock?.found && !naZapytanie
  const licencja = !!hasStockData && !!stock!.electronicLicense
  const zamowienieDostawcy = !!hasStockData && !!stock!.supplierOrder
  // Karta licencji e-mailem: zamiast paska kosztu kuriera informacja o kodzie e-mailem (dostawa 0 zł).
  const kartaLicencji = czyLicencjaElektroniczna(product)

  // Cena kartonowa (taśmy + etykiety) — zakup całego opakowania wychodzi taniej za rolkę:
  // niższa marża niż jednostkowa (taśmy 13% vs 20%, etykiety 10% vs 15%). Gdy live — cena
  // z serwera (cartonPrice, liczona z ceny zakupu w lib/ceny-pochodne), fallback z ceny
  // per-rolkę. Liczba rolek w kartonie ze snapshotu BlueStar.
  const isRibbon = product.subcategoryIds?.includes('tasmy-termotransferowe') ?? false
  const isLabel = product.subcategoryIds?.some(
    id => id === 'etykiety-termiczne' || id === 'etykiety-termotransferowe',
  ) ?? false
  const cartonQty = displayedPn
    ? (isRibbon ? ribbonCartonQty(displayedPn) : isLabel ? labelCartonQty(displayedPn) : null)
    : null
  const cartonMargin = isRibbon ? 1.13 : 1.10   // etykiety: 10%
  const singleMargin = isRibbon ? 1.20 : 1.15   // etykiety: 15%
  const cartonPerRollRaw = (isRibbon || isLabel) && price
    ? (stock?.cartonPrice ?? (price * cartonMargin) / singleMargin)
    : undefined
  const cartonPerRoll = cartonPerRollRaw ? Math.round(cartonPerRollRaw * 100) / 100 : undefined
  // Wariant niedostępny (brak stanu PL/EU/w drodze) → bez opcji kartonu (koszyk wyłączony).
  const variantUnavailable = !!hasStockData && !licencja && !zamowienieDostawcy && stock!.stockPL === 0 && stock!.stockDE === 0 && stock!.inDelivery === 0
  // Taśmy SATO: sprzedaż tylko w kartonach — `price` to już cena kartonu, bez osobnej opcji kartonu.
  const rolekSato = rolekWKartonieSatoKlient(product.manufacturerId, displayedPn)
  const showCarton = !rolekSato && !!(cartonQty && cartonQty > 1 && cartonPerRoll) && !variantUnavailable
  const cartonId = displayedPn ? `${displayedPn}__karton` : undefined

  // Rabat ilościowy (sprzedaż na sztuki): progi z danych produktu, ilość w koszyku do podświetlenia progu
  const tiers = product.priceTiers ?? []
  const hasTiers = tiers.length > 0
  // Karty plastikowe bez chipu sprzedajemy na opakowania (100 szt.), progi też liczą opakowania
  const isPack = product.subcategoryIds?.includes('karty-plastikowe') ?? false
  const unit = isPack ? 'opak.' : 'szt.'
  const tierQtyInCart = mounted && hasTiers ? getItem(product.id)?.quantity : undefined
  const fmt = (v: number) => v.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const handleAddTier = (qty: number) => {
    if (!price) return
    if (!isInCart(product.id)) {
      addItem({
        id: product.id,
        name: product.name,
        slug: product.slug,
        image: product.images[0],
        partNumber: displayedPn,
        priceNetto: price,
        priceTiers: tiers,
        categoryId: product.categoryId,
      })
    }
    updateQuantity(product.id, qty)
    openDrawer()
  }

  // Każde kliknięcie dodaje cały karton: pozycja ma krok ilości = liczba sztuk w kartonie.
  const handleAddCarton = () => {
    if (!cartonId || !showCarton) return
    addItem({
      id: cartonId,
      name: `${product.name}${variantName ? ` ${variantName}` : ''} — karton (${cartonQty} szt.)`,
      slug: product.slug,
      image: product.images[0],
      partNumber: displayedPn,
      priceNetto: cartonPerRoll,
      categoryId: product.categoryId,
      quantityStep: cartonQty!,
    })
    openDrawer()
  }

  return (
    <div className="relative z-[1] bg-gray-100 shadow-sm rounded-xl p-4 sm:p-6 mb-6">
      {badge && <div className="absolute top-4 right-4 sm:top-5 sm:right-5">{badge}</div>}
      {displayedPn && (
        <p className="text-xs font-mono text-gray-500 mb-2 flex items-center gap-1.5">
          PN: {displayedPn}
          {variantName && <PNVariantTooltip variantName={variantName} />}
        </p>
      )}
      <div className="flex items-baseline gap-2">
        {loading && !naZapytanie ? (
          <span className="inline-block h-9 w-40 bg-gray-200 rounded animate-pulse" />
        ) : price ? (
          <span className="text-2xl sm:text-3xl font-bold text-gray-900">
            {price.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł
          </span>
        ) : (
          <span className="text-lg sm:text-xl font-medium text-gray-700">Cena na zapytanie</span>
        )}
        {price && <span className="text-sm text-gray-500">netto{product.manufacturerId === 'brady' && product.categoryId === 'materialy-eksploatacyjne' ? ' / opak.' : product.subcategoryIds?.includes('etykiety-rfid') ? ' / rolka' : hasTiers || isPack ? ` / ${unit}` : ''}</span>}
        {DEVICE_CATEGORIES.has(product.categoryId) && <PriceTooltip />}
      </div>
      {/* Taśmy SATO: cena dotyczy kartonu — liczba rolek i cena za rolkę pod ceną */}
      {!loading && price && rolekSato && (
        <p className="text-sm text-gray-600 mt-1">
          za karton {rolekSato} rolek · {fmt(Math.round((price / rolekSato) * 100) / 100)} zł netto za rolkę
        </p>
      )}
      {((loading && !naZapytanie) || price) && (
        <p className="text-sm text-gray-400 mt-1">
          {loading ? (
            <span className="inline-block h-4 w-28 bg-gray-200 rounded animate-pulse" />
          ) : (
            <>{(price! * 1.23).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł brutto{rolekSato ? ' za karton' : ''}</>
          )}
        </p>
      )}

      {/* Rabat ilościowy (sprzedaż na sztuki, np. karty zbliżeniowe): cena za sztukę od progu,
          przycisk wrzuca do koszyka od razu ilość z progu; w koszyku cena przelicza się przy zmianie ilości */}
      {!loading && hasTiers && price && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <p className="text-xs text-gray-500">{isPack ? 'Cena za opakowanie zależy od ilości' : 'Cena za sztukę zależy od ilości'}</p>
          <ul className="mt-1 divide-y divide-slate-100 text-sm">
            <li className="flex items-center justify-between gap-3 py-1.5">
              <span className="text-gray-600">1–{tiers[0].minQty - 1} {unit}</span>
              <strong className="text-gray-900 tabular-nums">{fmt(price)} zł</strong>
            </li>
            {tiers.map((t) => (
              <li key={t.minQty} className="flex items-center justify-between gap-3 py-1.5 flex-wrap">
                <span className="text-gray-600">od {t.minQty} {unit}</span>
                <span className="flex items-center gap-3">
                  <strong className="text-gray-900 tabular-nums">{fmt(t.priceNetto)} zł</strong>
                  {/* sama ikona koszyka: pełny przycisk z tekstem był za duży jak na wiersz tabeli */}
                  <button
                    type="button"
                    onClick={() => handleAddTier(t.minQty)}
                    aria-label={tierQtyInCart === t.minQty ? `${t.minQty} ${unit} w koszyku` : `Do koszyka ${t.minQty} ${unit}`}
                    title={tierQtyInCart === t.minQty ? `${t.minQty} ${unit} w koszyku` : `Do koszyka: ${t.minQty} ${unit}`}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-md text-white shadow-sm transition-colors ${
                      tierQtyInCart === t.minQty
                        ? 'bg-green-600 hover:bg-green-700'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {tierQtyInCart === t.minQty ? <CheckIcon size={18} /> : <ShoppingCartIcon size={18} />}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Cena kartonowa (taśmy) — pełne opakowanie taniej za rolkę, z dodaniem do koszyka */}
      {!loading && showCarton && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-3 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-sm text-gray-700">
            <strong className="text-gray-900">
              {cartonPerRoll!.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł netto
            </strong>
            <span className="text-gray-500">/szt.</span> przy zakupie kartonu{' '}
            <strong className="text-gray-900">({cartonQty} szt.)</strong>
          </p>
          <Button
            size="sm"
            variant="primary"
            onClick={handleAddCarton}
            leftIcon={<PlusIcon size={16} />}
          >
            Zamów karton
          </Button>
        </div>
      )}

      {/* Stany magazynowe — bezpośrednio z kontekstu, bez osobnego fetcha */}
      {loading && displayedPn && !naZapytanie && (
        <div className="mt-3 flex items-center gap-2 text-sm text-gray-400 animate-pulse">
          <div className="w-2 h-2 bg-gray-300 rounded-full" />
          Sprawdzanie stanów magazynowych...
        </div>
      )}
      {/* Licencja e-mailem nie ma stanów magazynowych — sposób dostawy pokazuje wiersz dostawy niżej. */}
      {hasStockData && zamowienieDostawcy && (
        <div className="mt-3 flex items-center gap-2 text-sm text-gray-700">
          <span className="h-2 w-2 shrink-0 rounded-full bg-green-500" />
          <span>{stock!.deliveryText}</span>
        </div>
      )}
      {hasStockData && !licencja && !zamowienieDostawcy && (
        <div className="mt-3 space-y-1.5">
          {/* Taśmy SATO: stan u dystrybutora jest w kartonach (ta sama jednostka co cena). */}
          {stock!.stockPL > 0 && (
            <div className="flex items-center gap-2 text-sm">
              <div className="w-2 h-2 bg-green-500 rounded-full" />
              <span className="text-gray-600">
                Magazyn PL: <strong className="text-gray-900">{rolekSato ? liczbaKartonow(stock!.stockPL) : `${stock!.stockPL} szt.`}</strong>
                <span className="text-gray-400 ml-1">— wysyłka 24h</span>
              </span>
            </div>
          )}
          {stock!.stockDE > 0 && (
            <div className="flex items-center gap-2 text-sm">
              <div className="w-2 h-2 bg-yellow-500 rounded-full" />
              <span className="text-gray-600">
                Magazyn EU: <strong className="text-gray-900">{rolekSato ? liczbaKartonow(stock!.stockDE) : `${stock!.stockDE} szt.`}</strong>
                <span className="text-gray-400 ml-1">— wysyłka 2-3 dni</span>
              </span>
            </div>
          )}
          {stock!.stockPL === 0 && stock!.stockDE === 0 && stock!.inDelivery > 0 && (
            <div className="flex items-center gap-2 text-sm">
              <div className="w-2 h-2 bg-blue-500 rounded-full" />
              <span className="text-gray-600">
                W drodze: <strong className="text-gray-900">{rolekSato ? liczbaKartonow(stock!.inDelivery) : `${stock!.inDelivery} szt.`}</strong>
                {/* Przy pozycjach z magazynu podajemy termin wysyłki, a tutaj dotąd nie było go wcale.
                    Dystrybutor nie przekazuje daty dostawy per numer katalogowy, więc zamiast jej
                    zmyślać mówimy wprost, kiedy klient ją pozna. */}
                <span className="ml-1 text-gray-400">— termin potwierdzamy przy zamówieniu</span>
              </span>
            </div>
          )}
          {stock!.stockPL === 0 && stock!.stockDE === 0 && stock!.inDelivery === 0 && (
            <div className="flex items-center gap-2 text-sm">
              <div className="w-2 h-2 bg-red-400 rounded-full" />
              <span className="text-gray-500">Chwilowo niedostępn{isRibbon ? 'a' : 'y'}</span>
            </div>
          )}
        </div>
      )}

      {/* Koszt dostawy — te same progi co w koszyku (src/lib/shipping.ts).
          Panel jak ściana LED: zapętlone wideo z Higgsfield (Seedance 2.5) z jadącą furgonetką kurierską,
          tekst na ciemnym gradiencie po lewej. Przy ograniczonym ruchu w systemie wideo stoi na plakacie. */}
      {/* Koszt dostawy — te same progi co w koszyku (src/lib/shipping.ts). Pasek progu darmowej wysyłki:
          inna forma niż lista stanów i niż ciemne kafle poniżej; przy materiałach zachęca do większego zamówienia. */}
      {!loading && price && kartaLicencji && (
        <div className="mt-3 pt-3 border-t border-gray-200">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="text-gray-700">
              Dostawa <strong className="text-green-700">0 zł</strong>
            </span>
            <span className="text-gray-500">{LICENCJA_DOSTAWA}</span>
          </div>
        </div>
      )}
      {!loading && price && !kartaLicencji && (
        <div className="mt-3 pt-3 border-t border-gray-200">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            {isFreeShipping(price) ? (
              <>
                <span className="text-gray-700">
                  Dostawa <strong className="text-green-700">darmowa</strong>
                </span>
                <span className="text-gray-500">kurier w cenie od {FREE_SHIPPING_FROM_NETTO} zł netto</span>
              </>
            ) : (
              <>
                <span className="text-gray-700">
                  Dostawa <strong className="text-gray-900">{SHIPPING_COST_NETTO} zł netto</strong>
                </span>
                <span className="text-gray-500">
                  darmowa od {FREE_SHIPPING_FROM_NETTO} zł · brakuje{' '}
                  <strong className="text-gray-900">
                    {(FREE_SHIPPING_FROM_NETTO - price).toLocaleString('pl-PL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} zł
                  </strong>
                </span>
              </>
            )}
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-gray-200 overflow-hidden" aria-hidden="true">
            <div
              className={`h-full rounded-full ${isFreeShipping(price) ? 'bg-green-600' : 'bg-blue-500'}`}
              style={{ width: `${Math.min(100, Math.max(4, (price / FREE_SHIPPING_FROM_NETTO) * 100))}%` }}
            />
          </div>
        </div>
      )}
    </div>
  )
}

function PNVariantTooltip({ variantName }: { variantName: string }) {
  const [show, setShow] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const triggerRef = useRef<HTMLSpanElement>(null)

  const handleEnter = useCallback(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      setPos({ top: rect.bottom + 8, left: rect.left + rect.width / 2 })
    }
    setShow(true)
  }, [])

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={handleEnter}
        onMouseLeave={() => setShow(false)}
        onClick={() => setShow(s => !s)}
        className="inline-flex w-4 h-4 rounded-full bg-gray-300 text-white text-[10px] font-bold leading-none items-center justify-center cursor-help hover:bg-primary-500 transition-colors shrink-0"
        aria-label={`Wariant: ${variantName}`}
      >
        ?
      </span>
      {show && pos && createPortal(
        <span
          style={{ top: pos.top, left: pos.left }}
          className="fixed -translate-x-1/2 w-72 px-3 py-2 bg-gray-900 text-white text-xs font-normal rounded-lg text-left leading-relaxed z-[9999] whitespace-pre-line shadow-lg pointer-events-none"
        >
          {variantName}
          <span className="absolute bottom-full left-1/2 -translate-x-1/2 border-4 border-transparent border-b-gray-900" />
        </span>,
        document.body
      )}
    </>
  )
}

function PriceTooltip() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [open])

  return (
    <div ref={ref} className="relative inline-flex self-center">
      <button
        type="button"
        aria-label="Informacja o cenie"
        onClick={() => setOpen(o => !o)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        className="w-7 h-7 sm:w-[18px] sm:h-[18px] rounded-full bg-gray-300 text-gray-600 text-xs sm:text-[11px] font-semibold leading-none flex items-center justify-center hover:bg-gray-400 hover:text-white transition-colors cursor-pointer"
      >
        i
      </button>
      {open && (
        <div className="absolute right-0 sm:left-1/2 sm:-translate-x-1/2 bottom-full mb-2 w-56 sm:w-64 bg-gray-900 text-white text-xs leading-relaxed rounded-lg p-3 shadow-lg z-50">
          <p>Cena dotyczy 1 sztuki. Planujesz zakup większej ilości? Kliknij <strong>&bdquo;Zapytaj o produkt&rdquo;</strong> i podaj liczbę urządzeń &mdash; przygotujemy ofertę projektową z dedykowaną ceną.</p>
          <div className="absolute left-1/2 -translate-x-1/2 top-full w-0 h-0 border-x-[6px] border-x-transparent border-t-[6px] border-t-gray-900" />
        </div>
      )}
    </div>
  )
}
