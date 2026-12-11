'use client'

import { isZebraTerminalSlug } from '@/lib/zebra-terminal-pricing'

import { useEffect, useState, useMemo, useRef } from 'react'
import { variantAttributeTooltips } from '@/data/variant-attribute-tooltips'
import { createPortal } from 'react-dom'
import { Badge } from '@/components/ui'
import { Button } from '@/components/ui'
import { PlusIcon, CheckIcon, BellIcon, ChevronDownIcon } from '@/components/ui/Icons'
import { useCartStore } from '@/store/cartStore'
import { ProductVariant } from '@/data/products'
import { useSmartPrice } from './SmartPriceContext'
import AskAboutProductButton from './AskAboutProductButton'
import { LICENCJA_DOSTAWA } from '@/lib/licencje'

interface VariantsTableProps {
  productSlug: string
  productName: string
  productImage?: string
  variants: ProductVariant[]
  variantAttributeTooltips?: Record<string, string>
  manufacturerId?: string
  /** Cała karta na zapytanie (quoteOnly) — każdy wariant jak wariant quoteOnly */
  quoteOnly?: boolean
}

const availabilityConfig: Record<string, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' }> = {
  available: { label: 'Dostępny', variant: 'success' },
  check: { label: 'Niedostępny', variant: 'danger' },
  'on-order': { label: 'Niedostępny', variant: 'danger' },
  unavailable: { label: 'Niedostępny', variant: 'danger' },
}

const naZapytanieConfig = { label: 'Na zapytanie', variant: 'info' as const }

/** Licencja e-mailem w kolumnie „Magazyn”: krótko, pełny tekst w dymku (tabela bez poziomego przewijania). */
function LicenseCell() {
  return (
    <div className="relative group">
      <div className="flex items-center gap-1.5">
        <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
        <span className="text-xs text-gray-700 whitespace-nowrap">Kod e-mailem</span>
      </div>
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-gray-900 text-white text-xs rounded-lg whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-10">
        {LICENCJA_DOSTAWA}
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900" />
      </div>
    </div>
  )
}

/** Zapytanie o cenę wariantu na zapytanie — ten sam formularz co „Zapytaj o produkt”, z numerem PN w treści. */
function QuoteButton({ productName, productSlug, variant, size }: { productName: string; productSlug: string; variant: ProductVariant; size: 'sm' | 'md' }) {
  return (
    <AskAboutProductButton
      productName={`${productName} (${variant.partNumber})`}
      productSlug={productSlug}
      label="Zapytaj o cenę"
      initialMessage={`Proszę o wycenę: ${productName}${variant.name ? ` — ${variant.name}` : ''} (${variant.partNumber}).`}
      buttonClassName={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white font-medium text-gray-700 whitespace-nowrap hover:bg-gray-50 hover:border-gray-400 transition-colors ${size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'}`}
    />
  )
}

function StockCell({ stockPL, stockDE, inDelivery, incomingDate, loading }: { stockPL: number; stockDE: number; inDelivery: number; incomingDate?: string; loading: boolean }) {
  if (loading) {
    return <span className="text-xs text-gray-400 animate-pulse">...</span>
  }

  if (stockPL === 0 && stockDE === 0 && inDelivery === 0) {
    return <span className="text-xs text-gray-400">—</span>
  }

  if (stockPL === 0 && stockDE === 0 && inDelivery > 0) {
    return (
      <div className="relative group space-y-0.5">
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 bg-blue-500 rounded-full" />
          <span className="text-xs text-gray-700">W drodze: {inDelivery}</span>
        </div>
        {incomingDate && (
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-gray-900 text-white text-xs rounded-lg whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-10">
            ETA: {new Date(incomingDate).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })}
            <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900" />
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="relative group space-y-0.5">
      {stockPL > 0 && (
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
          <span className="text-xs text-gray-700">PL: {stockPL}</span>
        </div>
      )}
      {stockDE > 0 && (
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 bg-yellow-500 rounded-full" />
          <span className="text-xs text-gray-700">EU: {stockDE}</span>
        </div>
      )}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-gray-900 text-white text-xs rounded-lg whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-10">
        <div className="flex items-center gap-1.5 mb-1">
          <span className="w-1.5 h-1.5 bg-green-400 rounded-full" />
          PL — wysyłka 24 h
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 bg-yellow-400 rounded-full" />
          EU — wysyłka 2–3 dni
        </div>
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900" />
      </div>
    </div>
  )
}

function NotifyButton({ partNumber, productName }: { partNumber: string; productName: string }) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus()
    }
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email) return

    setStatus('sending')
    try {
      const res = await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, partNumber, productName }),
      })
      if (res.ok) {
        setStatus('done')
      } else {
        setStatus('error')
      }
    } catch {
      setStatus('error')
    }
  }

  if (status === 'done') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-green-600 font-medium">
        <CheckIcon size={14} />
        Powiadomimy Cię
      </span>
    )
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg px-3 py-2.5 transition-colors whitespace-nowrap"
      >
        <BellIcon size={14} />
        Powiadom
      </button>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-1">
      <input
        ref={inputRef}
        type="email"
        placeholder="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        className="w-32 px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500 focus:border-transparent"
      />
      <button
        type="submit"
        disabled={status === 'sending'}
        className="text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 rounded-lg px-3 py-2 transition-colors"
      >
        {status === 'sending' ? '...' : 'OK'}
      </button>
      <button
        type="button"
        onClick={() => { setOpen(false); setStatus('idle') }}
        className="text-gray-400 hover:text-gray-600 text-sm leading-none p-1"
      >
        &times;
      </button>
      {status === 'error' && (
        <span className="text-xs text-red-500">!</span>
      )}
    </form>
  )
}

const attributeTooltips = variantAttributeTooltips


function AttributeLabel({ label, extraTooltips }: { label: string; extraTooltips?: Record<string, string> }) {
  const tooltip = extraTooltips?.[label] || attributeTooltips[label]
  const [show, setShow] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const triggerRef = useRef<HTMLSpanElement>(null)

  if (!tooltip) return <>{label}</>
  // Słownik: „definicja\n• opcja…” → pierwsza linia pogrubiona, reszta w punktach.
  // Opisy per produkt bywają zwykłymi akapitami — wtedy bez pogrubienia, każdy akapit osobno.
  const rawLines = tooltip.split('\n').map(l => l.trim()).filter(Boolean)
  const structured = rawLines.length > 1 && rawLines.slice(1).every(l => l.trimStart().startsWith('•'))
  const tooltipLead = structured ? rawLines[0] : null
  const tooltipLines = structured ? rawLines.slice(1) : rawLines

  const handleEnter = () => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      setPos({ top: rect.bottom + 8, left: rect.left + rect.width / 2 })
    }
    setShow(true)
  }

  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
      {label}
      <span
        ref={triggerRef}
        onMouseEnter={handleEnter}
        onMouseLeave={() => setShow(false)}
        className="inline-flex w-4 h-4 rounded-full bg-gray-300 text-white text-[10px] font-bold leading-none items-center justify-center cursor-help hover:bg-primary-500 transition-colors"
        aria-label={`Wyjaśnienie: ${label}`}
      >
        ?
      </span>
      {show && pos && createPortal(
        <span
          style={{ top: pos.top, left: pos.left }}
          className="fixed -translate-x-1/2 w-80 px-3.5 py-2.5 bg-gray-900 text-white text-xs font-normal rounded-lg text-left leading-snug z-[9999] shadow-lg"
        >
          {/* pierwsza linia = definicja (pogrubiona), kolejne = opcje w punktach */}
          {tooltipLead ? <span className="block font-semibold text-white mb-1">{tooltipLead}</span> : null}
          {tooltipLines.map((line, i) => (
            <span key={i} className={structured ? 'block text-gray-200 pl-3 -indent-3 mt-0.5' : `block text-gray-100 ${i ? 'mt-1.5' : ''}`}>{line}</span>
          ))}
          <span className="absolute bottom-full left-1/2 -translate-x-1/2 border-4 border-transparent border-b-gray-900" />
        </span>,
        document.body
      )}
    </span>
  )
}

function DesktopRow({ variant, productSlug, productName, productImage, attributeKeys, rowIndex, mounted, stockData, stockLoading, addItem, isInCart, manufacturerId, quoteOnly }: {
  variant: ProductVariant
  productSlug: string
  productName: string
  productImage?: string
  attributeKeys: string[]
  rowIndex: number
  mounted: boolean
  stockData: Map<string, { found: boolean; stockPL: number; stockDE: number; inDelivery: number; incomingDate?: string; availability: 'available' | 'on-order' | 'unavailable'; price?: number; electronicLicense?: boolean; supplierOrder?: boolean; deliveryText?: string }>
  stockLoading: boolean
  addItem: (item: { id: string; name: string; slug: string; image?: string; partNumber: string; priceNetto?: number }) => void
  isInCart: (id: string) => boolean
  manufacturerId?: string
  quoteOnly?: boolean
}) {
  const inRFQ = mounted ? isInCart(`${productSlug}__${variant.partNumber}`) : false
  const stock = stockData.get(variant.partNumber)
  // Live nadpisuje editorial gdy dystrybutor zwrócił realny sygnał: found=true LUB totalStock>0
  // (np. override Jarltech, który nie ustawia found). Brak sygnału → editorial fallback.
  const liveSignal = !!stock && (stock.found || stock.stockPL > 0 || stock.stockDE > 0 || stock.inDelivery > 0)
  // Wariant na zapytanie: bez ceny i koszyka, zamiast nich „Zapytaj o cenę” (serwer nie podaje też ceny z API).
  const naZapytanie = !!quoteOnly || !!variant.quoteOnly
  const avail = naZapytanie ? naZapytanieConfig : liveSignal
    ? availabilityConfig[stock!.availability] ?? availabilityConfig.unavailable
    : (productSlug === 'zebra-zd421t' || isZebraTerminalSlug(productSlug)) ? { label: 'Do potwierdzenia', variant: 'warning' as const } : availabilityConfig[variant.availability] ?? availabilityConfig.unavailable
  const effectiveAvailability = liveSignal ? stock!.availability : (productSlug === 'zebra-zd421t' || isZebraTerminalSlug(productSlug)) ? 'unavailable' : variant.availability
  const isUnavailable = !naZapytanie && !stockLoading && (effectiveAvailability === 'unavailable' || effectiveAvailability === 'on-order')
  const livePrice = naZapytanie ? undefined : liveSignal && stock!.price ? stock!.price : (productSlug === 'zebra-zd421t' || isZebraTerminalSlug(productSlug)) ? undefined : variant.priceFrom
  const cartPrice = naZapytanie ? undefined : variant.promoPrice || livePrice

  return (
    <tr className={`${rowIndex % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-primary-50/50 transition-colors`}>
      <td className={`${attributeKeys.length >= 5 ? 'px-2' : 'px-3'} py-3.5 text-sm font-mono font-semibold text-gray-900 whitespace-nowrap`}>
        {variant.partNumber}
      </td>
      {attributeKeys.map((key) => (
        <td key={key} className={`${attributeKeys.length >= 5 ? 'px-2' : 'px-3'} py-3.5 text-sm text-gray-700 text-center`}>
          {variant.attributes[key] || '—'}
        </td>
      ))}
      <td className="px-3 py-3.5 text-sm whitespace-nowrap">
        {stockLoading && !naZapytanie ? (
          <span className="inline-block h-4 w-20 bg-gray-200 rounded animate-pulse" />
        ) : variant.promoPrice ? (
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-gray-400 line-through">
              {livePrice ? `${livePrice.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł` : ''}
            </span>
            <span className="font-bold text-red-600">
              {variant.promoPrice.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł
            </span>
            {variant.promoLabel && (
              <span className="inline-block text-[10px] font-bold text-white bg-red-500 rounded px-1.5 py-0.5 w-fit uppercase tracking-wide">
                {variant.promoLabel}
              </span>
            )}
          </div>
        ) : livePrice
            ? <span className="font-semibold text-gray-900">{`${livePrice.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`}</span>
            : 'Na zapytanie'
        }
      </td>
      <td className="px-3 py-3.5">
        {naZapytanie ? (
          <span className="text-xs text-gray-400">—</span>
        ) : !stockLoading && stock?.supplierOrder ? (
          <span className="block max-w-[13rem] text-xs text-gray-700">{stock.deliveryText?.replace('Dostępny — ', '')}</span>
        ) : !stockLoading && stock?.electronicLicense ? (
          <LicenseCell />
        ) : (
          <StockCell stockPL={stock?.stockPL ?? 0} stockDE={stock?.stockDE ?? 0} inDelivery={stock?.inDelivery ?? 0} incomingDate={stock?.incomingDate} loading={stockLoading} />
        )}
      </td>
      <td className="px-3 py-3.5 text-center">
        <Badge variant={avail.variant}>{avail.label}</Badge>
      </td>
      <td className="sticky right-0 z-10 bg-inherit px-3 py-3.5 text-center whitespace-nowrap shadow-[-8px_0_12px_-8px_rgba(0,0,0,0.12)]">
        {naZapytanie ? (
          <QuoteButton productName={productName} productSlug={productSlug} variant={variant} size="sm" />
        ) : isUnavailable ? (
          <NotifyButton partNumber={variant.partNumber} productName={`${productName} (${variant.partNumber})`} />
        ) : !cartPrice ? (
          <span className="text-xs text-gray-400">Zapytaj</span>
        ) : (
          <Button
            size="sm"
            variant={inRFQ ? 'secondary' : manufacturerId === 'zebra' ? 'zebra' : 'primary'}
            onClick={() => addItem({
              id: `${productSlug}__${variant.partNumber}`,
              // nazwa z konfiguracją: w koszyku klient ma widzieć, co wybrał, nie tylko PN
              name: variant.name ? `${productName} — ${variant.name}` : productName,
              slug: productSlug,
              image: productImage,
              partNumber: variant.partNumber,
              priceNetto: cartPrice,
            })}
            leftIcon={inRFQ ? <CheckIcon size={14} /> : <PlusIcon size={14} />}
          >
            {inRFQ ? 'Dodano' : 'Koszyk'}
          </Button>
        )}
      </td>
    </tr>
  )
}

function MobileCard({ variant, productSlug, productName, productImage, attributeKeys, mounted, stockData, stockLoading, addItem, isInCart, variantAttributeTooltips, manufacturerId, quoteOnly }: {
  variant: ProductVariant
  productSlug: string
  productName: string
  productImage?: string
  attributeKeys: string[]
  mounted: boolean
  stockData: Map<string, { found: boolean; stockPL: number; stockDE: number; inDelivery: number; incomingDate?: string; availability: 'available' | 'on-order' | 'unavailable'; price?: number; electronicLicense?: boolean; supplierOrder?: boolean; deliveryText?: string }>
  stockLoading: boolean
  addItem: (item: { id: string; name: string; slug: string; image?: string; partNumber: string; priceNetto?: number }) => void
  isInCart: (id: string) => boolean
  variantAttributeTooltips?: Record<string, string>
  manufacturerId?: string
  quoteOnly?: boolean
}) {
  const inRFQ = mounted ? isInCart(`${productSlug}__${variant.partNumber}`) : false
  const stock = stockData.get(variant.partNumber)
  // Live nadpisuje editorial gdy dystrybutor zwrócił realny sygnał: found=true LUB totalStock>0
  // (np. override Jarltech, który nie ustawia found). Brak sygnału → editorial fallback.
  const liveSignal = !!stock && (stock.found || stock.stockPL > 0 || stock.stockDE > 0 || stock.inDelivery > 0)
  // Wariant na zapytanie: bez ceny i koszyka, zamiast nich „Zapytaj o cenę” (serwer nie podaje też ceny z API).
  const naZapytanie = !!quoteOnly || !!variant.quoteOnly
  const avail = naZapytanie ? naZapytanieConfig : liveSignal
    ? availabilityConfig[stock!.availability] ?? availabilityConfig.unavailable
    : (productSlug === 'zebra-zd421t' || isZebraTerminalSlug(productSlug)) ? { label: 'Do potwierdzenia', variant: 'warning' as const } : availabilityConfig[variant.availability] ?? availabilityConfig.unavailable
  const effectiveAvailability = liveSignal ? stock!.availability : (productSlug === 'zebra-zd421t' || isZebraTerminalSlug(productSlug)) ? 'unavailable' : variant.availability
  const isUnavailable = !naZapytanie && !stockLoading && (effectiveAvailability === 'unavailable' || effectiveAvailability === 'on-order')
  const livePrice = naZapytanie ? undefined : liveSignal && stock!.price ? stock!.price : (productSlug === 'zebra-zd421t' || isZebraTerminalSlug(productSlug)) ? undefined : variant.priceFrom
  const cartPrice = naZapytanie ? undefined : variant.promoPrice || livePrice

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
      <div className="flex items-start justify-between">
        <div>
          <span className="text-xs text-gray-500 uppercase tracking-wide">Part Number</span>
          <p className="text-sm font-mono font-semibold text-gray-900 break-all">{variant.partNumber}</p>
        </div>
        <Badge variant={avail.variant}>{avail.label}</Badge>
      </div>

      <div className="grid grid-cols-1 xs:grid-cols-2 gap-2">
        {attributeKeys.map((key) => (
          <div key={key}>
            <span className="text-xs text-gray-500"><AttributeLabel label={key} extraTooltips={variantAttributeTooltips} /></span>
            <p className="text-sm font-medium text-gray-900">
              {variant.attributes[key] || '—'}
            </p>
          </div>
        ))}
      </div>

      {!stockLoading && !naZapytanie && stock?.supplierOrder && (
        <p className="text-xs text-gray-700">{stock.deliveryText}</p>
      )}
      {!stockLoading && !naZapytanie && stock?.electronicLicense && (
        <div className="flex items-center gap-1 text-xs text-gray-600">
          <span className="w-1.5 h-1.5 bg-green-500 rounded-full" />
          {LICENCJA_DOSTAWA}
        </div>
      )}
      {!stockLoading && stock && (stock.stockPL > 0 || stock.stockDE > 0) && (
        <div className="flex items-center gap-3 text-xs text-gray-600">
          {stock.stockPL > 0 && (
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-green-500 rounded-full" />
              PL: {stock.stockPL} szt.
            </span>
          )}
          {stock.stockDE > 0 && (
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-yellow-500 rounded-full" />
              EU: {stock.stockDE} szt.
            </span>
          )}
        </div>
      )}
      {!stockLoading && stock && stock.stockPL === 0 && stock.stockDE === 0 && stock.inDelivery > 0 && (
        <div className="flex items-center gap-2 text-xs text-gray-600">
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 bg-blue-500 rounded-full" />
            W drodze: {stock.inDelivery} szt.
          </span>
          {stock.incomingDate && (
            <span className="text-blue-500">
              (ETA: {new Date(stock.incomingDate).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })})
            </span>
          )}
        </div>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-gray-100">
        <div>
          {stockLoading && !naZapytanie ? (
            <span className="inline-block h-5 w-24 bg-gray-200 rounded animate-pulse" />
          ) : variant.promoPrice ? (
              <div>
                <span className="text-sm text-gray-400 line-through block">
                  {livePrice ? `${livePrice.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł` : ''}
                </span>
                <span className="text-lg font-bold text-red-600">
                  {variant.promoPrice.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł
                </span>
                <span className="text-xs text-gray-500"> netto</span>
                {variant.promoLabel && (
                  <span className="ml-2 inline-block text-[10px] font-bold text-white bg-red-500 rounded px-1.5 py-0.5 uppercase tracking-wide">
                    {variant.promoLabel}
                  </span>
                )}
              </div>
            ) : livePrice ? (
              <div>
                <span className="text-lg font-bold text-gray-900">
                  {livePrice.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł
                </span>
                <span className="text-xs text-gray-500"> netto</span>
              </div>
            ) : (
              <span className="text-sm text-gray-600">Cena na zapytanie</span>
            )
          }
        </div>
        {naZapytanie ? (
          <QuoteButton productName={productName} productSlug={productSlug} variant={variant} size="md" />
        ) : isUnavailable ? (
          <NotifyButton partNumber={variant.partNumber} productName={`${productName} (${variant.partNumber})`} />
        ) : (
          <Button
            size="md"
            variant={inRFQ ? 'secondary' : manufacturerId === 'zebra' ? 'zebra' : 'primary'}
            onClick={() => addItem({
              id: `${productSlug}__${variant.partNumber}`,
              // nazwa z konfiguracją: w koszyku klient ma widzieć, co wybrał, nie tylko PN
              name: variant.name ? `${productName} — ${variant.name}` : productName,
              slug: productSlug,
              image: productImage,
              partNumber: variant.partNumber,
              priceNetto: cartPrice,
            })}
            leftIcon={inRFQ ? <CheckIcon size={16} /> : <PlusIcon size={16} />}
          >
            {inRFQ ? 'Dodano' : 'Koszyk'}
          </Button>
        )}
      </div>
    </div>
  )
}

export default function VariantsTable({ productSlug, productName, productImage, variants, variantAttributeTooltips, manufacturerId, quoteOnly }: VariantsTableProps) {
  const { addItem, isInCart } = useCartStore()
  const [mounted, setMounted] = useState(false)
  const [showUnavailable, setShowUnavailable] = useState(false)

  const { stockData, loading: stockLoading } = useSmartPrice()

  useEffect(() => {
    setMounted(true)
  }, [])

  const attributeKeys = useMemo(() => Array.from(
    new Set(variants.flatMap((v) => Object.keys(v.attributes)))
  ), [variants])

  // Podział na dostępne i niedostępne
  // Gdy stock się ładuje, pokaż wszystko razem (bez podziału)
  const { availableVariants, unavailableVariants } = useMemo(() => {
    if (stockLoading) {
      return { availableVariants: variants, unavailableVariants: [] as ProductVariant[] }
    }
    const available: ProductVariant[] = []
    const unavailable: ProductVariant[] = []
    for (const v of variants) {
      const stock = stockData.get(v.partNumber)
      const liveSignal = !!stock && (stock.found || stock.stockPL > 0 || stock.stockDE > 0 || stock.inDelivery > 0)
      const effectiveAvailability = liveSignal ? stock!.availability : v.availability
      // Wariant na zapytanie zostaje na liście głównej — jest w ofercie, tylko bez ceny.
      if (!quoteOnly && !v.quoteOnly && (effectiveAvailability === 'unavailable' || effectiveAvailability === 'on-order')) {
        unavailable.push(v)
      } else {
        available.push(v)
      }
    }
    return { availableVariants: available, unavailableVariants: unavailable }
  }, [variants, stockData, stockLoading, quoteOnly])

  if (variants.length === 0) return null

  const sharedProps = { productSlug, productName, productImage, attributeKeys, mounted, stockData, stockLoading, addItem, isInCart, variantAttributeTooltips, manufacturerId, quoteOnly }
  const colCount = 5 + attributeKeys.length // PN + attrs + cena + magazyn + status + akcja
  // Przy wielu atrybutach (np. TC501: 6) tabela nie mieściła się w kolumnie —
  // ciaśniejsze odstępy i nagłówki łamane na dwie linie zamiast jednej długiej
  const dense = attributeKeys.length >= 5

  return (
    <section id="warianty">
      <h2 className="text-2xl font-bold text-gray-900 mb-4">Dostępne warianty</h2>

      {/* Desktop: tabela */}
      <div className="hidden md:block overflow-x-auto bg-gray-50 rounded-xl">
        <table className="w-full">
          <caption className="sr-only">Warianty i konfiguracje {productName}</caption>
          <thead>
            <tr className="bg-gray-100 border-b border-gray-200">
              <th scope="col" className={`${dense ? 'px-2' : 'px-3'} py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider first:rounded-tl-xl`}>
                Part Number
              </th>
              {attributeKeys.map((key) => (
                <th key={key} scope="col" className={`${dense ? 'px-2' : 'px-3'} py-3 text-center text-xs font-semibold text-gray-500 uppercase ${dense ? 'tracking-normal' : 'tracking-wider'} leading-tight ${dense ? 'min-w-[5.5rem] whitespace-normal [word-break:normal] [overflow-wrap:normal]' : 'whitespace-nowrap'}`}>
                  <AttributeLabel label={key} extraTooltips={variantAttributeTooltips} />
                </th>
              ))}
              <th scope="col" className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Cena netto
              </th>
              <th scope="col" className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Magazyn
              </th>
              <th scope="col" className="px-3 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th scope="col" className="sticky right-0 z-10 bg-gray-100 px-3 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider rounded-tr-xl shadow-[-8px_0_12px_-8px_rgba(0,0,0,0.12)]">
                Akcja
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {availableVariants.map((variant, i) => (
              <DesktopRow key={variant.partNumber} variant={variant} rowIndex={i} {...sharedProps} />
            ))}
          </tbody>
          {unavailableVariants.length > 0 && (
            <tbody>
              <tr>
                <td colSpan={colCount}>
                  <button
                    onClick={() => setShowUnavailable(!showUnavailable)}
                    className="w-full flex items-center justify-center gap-2 py-3 text-sm font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    <ChevronDownIcon size={16} className={`transition-transform duration-200 ${showUnavailable ? 'rotate-180' : ''}`} />
                    {showUnavailable
                      ? 'Ukryj niedostępne warianty'
                      : `Pokaż niedostępne warianty (${unavailableVariants.length})`}
                  </button>
                </td>
              </tr>
            </tbody>
          )}
          {showUnavailable && unavailableVariants.length > 0 && (
            <tbody className="divide-y divide-gray-200 bg-gray-50/50">
              {unavailableVariants.map((variant, i) => (
                <DesktopRow key={variant.partNumber} variant={variant} rowIndex={i} {...sharedProps} />
              ))}
            </tbody>
          )}
        </table>
      </div>

      {/* Mobile: karty */}
      <div className="md:hidden space-y-3">
        {availableVariants.map((variant) => (
          <MobileCard key={variant.partNumber} variant={variant} {...sharedProps} />
        ))}

        {unavailableVariants.length > 0 && (
          <>
            <button
              onClick={() => setShowUnavailable(!showUnavailable)}
              className="w-full flex items-center justify-center gap-2 py-3 text-sm font-medium text-gray-500 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
            >
              <ChevronDownIcon size={16} className={`transition-transform duration-200 ${showUnavailable ? 'rotate-180' : ''}`} />
              {showUnavailable
                ? 'Ukryj niedostępne warianty'
                : `Pokaż niedostępne warianty (${unavailableVariants.length})`}
            </button>
            {showUnavailable && unavailableVariants.map((variant) => (
              <MobileCard key={variant.partNumber} variant={variant} {...sharedProps} />
            ))}
          </>
        )}
      </div>
    </section>
  )
}
