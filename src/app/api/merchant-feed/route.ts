import { getBradyOffer, getBradyStock } from '@/lib/brady-offers'
import { NextResponse } from 'next/server'
import { przeliczCeneSato, rolekWKartonieSato } from '@/lib/sato-karton'
import {
  products,
  getCategoryById,
  getSubcategoryById,
  getManufacturerById,
  variantSizeSlug,
  isThermalLabelProduct,
  isTransferLabelProduct,
  isRibbonProduct,
  type Product,
  type ProductVariant,
} from '@/data/products'
import { prisma } from '@/lib/db'
import { isValidGtin } from '@/lib/allegro/gtin'
import { nalozRegulyLicencji } from '@/lib/licencje-katalog'
import { czyLicencjaElektroniczna, czyNaZapytanie } from '@/lib/licencje'
import { gtinyDrukarkiZebra } from '@/lib/gtin-drukarek-zebra'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const SITE_URL = 'https://www.takma.com.pl'
const VAT = 1.23 // Google Shopping PL: cena brutto. Feed = cena sklepowa (StockCache.price) × VAT.

// Google availability: in_stock / out_of_stock / preorder / backorder.
// 'on-order' → out_of_stock: backorder wymaga availability_date (Google odrzuca bez niej),
// a dostępność trzymamy binarnie — jest na stanie albo nie ma.
const availabilityMap: Record<string, string> = {
  available: 'in_stock',
  'on-order': 'out_of_stock',
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function stripMarkdown(text: string): string {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1')
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.lastIndexOf(' ', max)
  return (cut > 0 ? text.slice(0, cut) : text.slice(0, max)) + '...'
}

function getCategoryPath(categoryId: string, subcategoryIds?: string[]): string {
  const category = getCategoryById(categoryId)
  if (!category) return ''
  if (subcategoryIds?.length) {
    const sub = subcategoryIds.map(id => getSubcategoryById(id)).find(s => s && !s.id.startsWith('akcesoria'))
    if (sub) return `${category.name} > ${sub.name}`
  }
  return category.name
}

function buildItem(opts: {
  id: string
  title: string
  description: string
  link: string
  imageLink: string
  price: string // brutto, np. "124.55"
  availability: string
  brand: string
  mpn: string
  /** Do 10 kodów — Google łączy ofertę z produktem po dowolnym z nich */
  gtiny?: string[]
  itemGroupId?: string
  productType?: string
  googleProductCategory?: string
  /** Licencja e-mailem: dostawa 0 zł zamiast stawek kuriera z ustawień konta Merchant Center */
  bezDostawy?: boolean
  handlingDays?: { min: number; max: number }
}): string {
  const lines = [
    '    <item>',
    `      <g:id>${escapeXml(opts.id)}</g:id>`,
    `      <title>${escapeXml(opts.title)}</title>`,
    `      <description>${escapeXml(opts.description)}</description>`,
    `      <link>${escapeXml(opts.link)}</link>`,
    `      <g:image_link>${escapeXml(opts.imageLink)}</g:image_link>`,
    `      <g:price>${opts.price} PLN</g:price>`,
    `      <g:availability>${opts.availability}</g:availability>`,
    `      <g:brand>${escapeXml(opts.brand)}</g:brand>`,
    `      <g:mpn>${escapeXml(opts.mpn)}</g:mpn>`,
    `      <g:condition>new</g:condition>`,
  ]
  for (const g of (opts.gtiny ?? []).slice(0, 10)) lines.push(`      <g:gtin>${escapeXml(g)}</g:gtin>`)
  if (opts.itemGroupId) lines.push(`      <g:item_group_id>${escapeXml(opts.itemGroupId)}</g:item_group_id>`)
  if (opts.productType) lines.push(`      <g:product_type>${escapeXml(opts.productType)}</g:product_type>`)
  if (opts.googleProductCategory) lines.push(`      <g:google_product_category>${opts.googleProductCategory}</g:google_product_category>`)
  if (opts.bezDostawy) lines.push('      <g:shipping><g:country>PL</g:country><g:price>0.00 PLN</g:price></g:shipping>')
  if (opts.handlingDays) {
    lines.push(`      <g:min_handling_time>${opts.handlingDays.min}</g:min_handling_time>`)
    lines.push(`      <g:max_handling_time>${opts.handlingDays.max}</g:max_handling_time>`)
  }
  lines.push('    </item>')
  return lines.join('\n')
}

interface Candidate {
  product: Product
  variant?: ProductVariant
  pn: string
}

interface StockRow {
  partNumber: string
  price: number | null
  availability: string
  totalStock: number
  found: boolean
  electronicLicense?: boolean
  supplierOrder?: boolean
}

/** Kategoria z taksonomii Google (identyfikator). 952 = Artykuły biurowe > Sprzęt biurowy > Drukarki do etykiet,
 *  543648 = Terminale POS (komputery POS z ekranem dotykowym; także ekrany KDS i kioski samoobsługowe SUNMI i Zebra),
 *  328 = Elektronika > Komputery > Laptopy. */
const GOOGLE_CATEGORY: Record<string, string> = {
  'drukarki-etykiet': '952',
  'komputery-pos': '543648',
  'ekrany-kds': '543648',
  'kioski-samoobslugowe': '543648',
  'laptopy-przemyslowe': '328',
}

/** Terminal z wbudowaną drukarką (SUNMI V3, V3H, V3 Plus) to dla kupujących terminal POS;
 *  komputer POS z drukarką (SUNMI T3 80 mm) ma typ „Komputer POS z drukarką”. */
function maDrukarke(product: Product): boolean {
  return product.specifications.some(s => /^Drukarka/i.test(s.name))
}

/** Typ urządzenia na początku tytułu. Nazwy modeli („Zebra ZD421t”) nie mówią, że to drukarka,
 *  a Google dopasowuje oferty do zapytań w rodzaju „drukarka etykiet zebra”. Akcesoria bez
 *  prefiksu — ich nazwy zaczynają się od typu („Stacja…”, „Etui…”). */
function typUrzadzenia(product: Product): string | null {
  switch (product.categoryId) {
    case 'drukarki-etykiet': {
      if (/drukark/i.test(product.name)) return null
      const sub = product.subcategoryIds ?? []
      if (sub.includes('mobilne-drukarki-etykiet')) return 'Mobilna drukarka etykiet'
      if (sub.includes('kolorowe-drukarki-etykiet')) return 'Kolorowa drukarka etykiet'
      return 'Drukarka etykiet'
    }
    case 'terminale-mobilne':
      if (/terminal|kolektor/i.test(product.name)) return null
      return maDrukarke(product) ? 'Terminal POS' : 'Terminal mobilny'
    case 'skanery-kodow-kreskowych':
      return /skaner|czytnik/i.test(product.name) ? null : 'Skaner kodów kreskowych'
    case 'drukarki-pos':
      return /drukark/i.test(product.name) ? null : 'Drukarka paragonów'
    case 'komputery-pos':
      if (/komputer/i.test(product.name)) return null
      return maDrukarke(product) ? 'Komputer POS z drukarką' : 'Komputer POS'
    case 'ekrany-kds':
      return /ekran/i.test(product.name) ? null : 'Ekran KDS'
    case 'kioski-samoobslugowe':
      return /kiosk/i.test(product.name) ? null : 'Kiosk samoobsługowy'
    case 'laptopy-przemyslowe':
      return /laptop|notebook/i.test(product.name) ? null : 'Laptop przemysłowy'
    default:
      return null
  }
}

/** Kategoria Google dla SUNMI: 543648 Terminale POS, 5256 Palmtopy > Kolektory danych,
 *  4739 Futerały na urządzenia PDA, 4737 Akcesoria do urządzeń PDA, 4283 Szuflady kasowe,
 *  5459 Stojaki do drukarek. Pozostałe według GOOGLE_CATEGORY. */
function kategoriaGoogle(product: Product): string | undefined {
  if (product.manufacturerId === 'sunmi') {
    if (product.categoryId === 'terminale-mobilne') return maDrukarke(product) ? '543648' : '5256'
    if (product.categoryId === 'akcesoria' && /^Szuflada kasowa\b/.test(product.name)) return '4283'
    if (product.categoryId === 'akcesoria' && /^Podstawa SUNMI na dwie drukarki\b/.test(product.name)) return '5459'
    if (product.categoryId === 'akcesoria') return /^Etui\b/.test(product.name) ? '4739' : '4737'
  }
  return GOOGLE_CATEGORY[product.categoryId]
}

/** Wartość „Tak” w nazwie wariantu („…, SE4770, Tak, GMS EDLA”) nic nie mówi w tytule —
 *  zamieniamy ją na nazwę cechy z atrybutów („NFC”), a „Brak”/„Nie” na „NFC: brak”.
 *  Części nazwy rozdziela „, ” albo „ · ”. */
function etykietaWariantu(variant: ProductVariant): string {
  const atrybuty = Object.entries(variant.attributes ?? {})
  const uzyte = new Set<string>()
  const cecha = (wartosc: string) => {
    const znaleziona = atrybuty.find(([nazwa, w]) => w === wartosc && !uzyte.has(nazwa))?.[0]
    if (znaleziona) uzyte.add(znaleziona)
    return znaleziona
  }
  return variant.name.split(/(, | · )/).map(czesc => {
    if (czesc === 'Tak') return cecha('Tak') ?? czesc
    if (czesc === 'Brak' || czesc === 'Nie') {
      const nazwa = cecha(czesc)
      return nazwa ? `${nazwa}: brak` : czesc
    }
    return czesc
  }).join('')
}

/** Tytuł bez typu urządzenia. Gdy nazwa wariantu zaczyna się od PN (SUNMI), układ
 *  „[Marka] [Model] [cechy] ([PN])”; pozostałe produkty bez zmian: „[Nazwa] — [wariant]”. */
function tytulBazowy(product: Product, variant?: ProductVariant): string {
  if (!variant) return product.name
  const etykieta = etykietaWariantu(variant)
  const pn = variant.partNumber
  if (etykieta === pn) return `${product.name} (${pn})`
  if (etykieta.startsWith(`${pn}, `)) return `${product.name} ${etykieta.slice(pn.length + 2)} (${pn})`
  return `${product.name} — ${etykieta}`
}

/** Pierwszy obraz nadający się do Merchant Center.
 *  Google odrzuca SVG („Unsupported image type"), a placeholder.svg wystawiał
 *  w feedzie produkty bez własnego zdjęcia. Na stronie placeholder zostaje —
 *  z feedu taka oferta wypada, bo lepiej jej nie mieć niż mieć odrzuconą. */
function feedImage(images?: string[]): string | null {
  const raster = (images ?? []).find(src => /\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(src))
  return raster ?? null
}

export async function GET() {
  // 1) Kandydaci (produkt lub wariant) z PN.
  const candidates: Candidate[] = []
  for (const product of products) {
    // These illustrations include optional terminals/batteries that are not sold with the accessory.
    // Keep them on product pages, but do not advertise them as exact-product Merchant images.
    if (['sunmi-c14004127', 'sunmi-c14004131', 'sunmi-c14004143', 'sunmi-c14004144'].includes(product.id)) continue
    if (!feedImage(product.images)) continue
    // Zapowiedź nie trafia do feedu nawet wtedy, gdy cache ma cenę dla jej PN.
    if (product.comingSoon) continue
    if (product.variants && product.variants.length > 0) {
      for (const v of product.variants) candidates.push({ product, variant: v, pn: v.partNumber })
    } else {
      const pn = product.specifications.find(s => s.name === 'Part Number')?.value || product.id
      candidates.push({ product, pn })
    }
  }

  // 2) Live ceny/stan (StockCache) + EAN (ProductEan) wsadowo.
  const pns = Array.from(new Set(candidates.map(c => c.pn)))
  const stockMap = new Map<string, StockRow>()
  const eanMap = new Map<string, string>()
  try {
    for (let i = 0; i < pns.length; i += 500) {
      const chunk = pns.slice(i, i + 500)
      const [sc, eans] = await Promise.all([
        prisma.stockCache.findMany({
          where: { partNumber: { in: chunk } },
          select: { partNumber: true, price: true, ingramPrice: true, availability: true, totalStock: true, found: true },
        }),
        prisma.productEan.findMany({
          where: { partNumber: { in: chunk.map(s => s.toUpperCase()) } },
          select: { partNumber: true, ean: true },
        }),
      ])
      // Te same reguły licencji co na stronie: licencja z ceną jest dostępna mimo zerowego stanu,
      // pozycja na zapytanie traci cenę z cache.
      // Taśmy SATO: cena kartonu przeliczona z ceny zakupu (lib/sato-karton), cena zakupu nie trafia do feedu.
      for (const { ingramPrice: _cenaZakupu, ...r } of sc.map(przeliczCeneSato)) stockMap.set(r.partNumber, nalozRegulyLicencji(r))
      for (const r of eans) if (isValidGtin(r.ean)) eanMap.set(r.partNumber, r.ean)
    }
  } catch (err) {
    console.error('[merchant-feed] błąd StockCache/ProductEan — fallback do cen statycznych:', err)
  }

  // 3) Itemy — tylko dostępne, cena brutto live (fallback priceFrom).
  // Deduplikacja po PN: ten sam akcesoryjny PN bywa cross-listowany na kilku
  // stronach produktu — w feedzie musi wystąpić raz (Google odrzuca duplikaty id).
  const seenPns = new Set<string>()
  const items: string[] = []
  for (const c of candidates) {
    if (seenPns.has(c.pn)) continue
    // Karta albo wariant na zapytanie (edycje Enterprise) nie trafia do Merchant Center.
    if (czyNaZapytanie(c.product, c.pn)) continue
    const bradyOffer = getBradyOffer(c.pn)
    // Bez końcowego terminu nie deklarujemy szybkości wysyłki w Merchant Center.
    if (bradyOffer?.delivery === 'over30') continue
    const sc = getBradyStock(c.pn) ?? stockMap.get(c.pn)
    const liveNet = sc?.found && sc.price && sc.price > 0
      ? sc.price
      : (c.variant?.priceFrom ?? c.product.priceFrom)
    if (!liveNet || liveNet <= 0) continue

    const availRaw = sc?.found ? sc.availability : (c.variant?.availability ?? c.product.availability)
    if (availRaw === 'unavailable') continue
    if (sc?.found && sc.totalStock <= 0 && !sc.electronicLicense && !sc.supplierOrder) continue

    const priceGross = (Math.round(liveNet * VAT * 100) / 100).toFixed(2)
    const availability = availabilityMap[availRaw] || 'in_stock'

    const manufacturer = getManufacturerById(c.product.manufacturerId)
    const brand = manufacturer?.name || 'Zebra'
    const imageLink = `${SITE_URL}${feedImage(c.product.images)}`
    const productType = getCategoryPath(c.product.categoryId, c.product.subcategoryIds)
    const description = truncate(
      stripMarkdown(c.product.description || c.product.shortDescription || ''),
      5000,
    )
    // Kod z ProductEan + kody drukarek Zebra z katalogu (ten sam model ma kody na różne rynki);
    // bez duplikatów tego samego kodu zapisanego w 12 i 13 cyfrach
    const gtiny = [eanMap.get(c.pn.toUpperCase()), ...gtinyDrukarkiZebra(c.pn)]
      .filter((g): g is string => isValidGtin(g))
      .filter((g, i, a) => a.findIndex((x) => x.padStart(14, '0') === g.padStart(14, '0')) === i)

    // Strony statyczne wariantów istnieją tylko dla etykiet/taśm — urządzenia
    // przez ?pn= (bez tego Google dostawał 404 dla 45% ofert; szczegóły: ceneo-feed).
    const hasStaticVariantPage =
      isThermalLabelProduct(c.product) || isTransferLabelProduct(c.product) || isRibbonProduct(c.product)
    const sizeSlug = c.variant ? variantSizeSlug(c.variant) : ''
    const link = c.variant
      ? hasStaticVariantPage && sizeSlug
        ? `${SITE_URL}/produkt/${c.product.slug}/${sizeSlug}/${c.variant.partNumber}`
        : `${SITE_URL}/produkt/${c.product.slug}?pn=${encodeURIComponent(c.variant.partNumber)}`
      : `${SITE_URL}/produkt/${c.product.slug}`

    // "Uchwyt pistoletowy" wyzwala klasyfikator GMC "Guns and Parts" (odrzucenie) —
    // w feedzie neutralna nazwa; na stronie produktu nazwa bez zmian
    // Taśmy SATO: sprzedaż tylko w kartonach — cena dotyczy kartonu, więc tytuł to mówi.
    const rolekSato = rolekWKartonieSato(c.pn)
    const rawTitle = `${tytulBazowy(c.product, c.variant)}${rolekSato ? `, karton ${rolekSato} rolek` : ''}`
    const typ = typUrzadzenia(c.product)
    const title = truncate(`${typ ? `${typ} ` : ''}${rawTitle}`.replace(/uchwyt pistoletowy/gi, 'Rękojeść skanera (trigger)'), 146) // truncate dopisuje „...”, limit Google to 150 znaków

    items.push(buildItem({
      id: c.pn,
      title,
      description,
      link,
      imageLink,
      price: priceGross,
      availability,
      brand,
      mpn: c.pn,
      gtiny,
      itemGroupId: c.variant ? c.product.slug : undefined,
      productType,
      googleProductCategory: kategoriaGoogle(c.product),
      bezDostawy: czyLicencjaElektroniczna(c.product),
      handlingDays: bradyOffer ? bradyOffer.delivery === '30' ? { min: 30, max: 30 } : { min: 7, max: 14 } : undefined,
    }))
    seenPns.add(c.pn)
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>TAKMA — Produkty AutoID</title>
    <link>${SITE_URL}</link>
    <description>Drukarki etykiet, skanery kodów, terminale mobilne, materiały eksploatacyjne — B2B AutoID</description>
${items.join('\n')}
  </channel>
</rss>`

  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}
