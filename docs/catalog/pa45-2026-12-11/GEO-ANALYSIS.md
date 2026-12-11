# Brady PA45 — kontrola karty, 2026-12-11

## Zakres
Jedna karta rodziny PA45, 6 konfiguracji (po 3 PA45S / PA45L), 14 oddzielnych kart akcesoriów. Aktualna marka Brady, Honeywell jako alias wyszukiwania. Ceny z publicznego API TAKMA, nie z BCMarket. Dwie baterie bez znalezionej oferty: wycena na zapytanie, bez oferty 0 zł w schema.

## Źródła parametrów
- Producent: https://automation.honeywell.com/us/en/products/productivity-solutions/printers/mobile-printers/pa45-mobile-thermal-printers
- Karta producenta Rev B 11/26: https://www.jarltech.com/sites/default/files/documents/product/datasheet/en/brady-pa45-mobile-printer-dts-rev-b-1126-1.pdf
- Przewodnik producenta Rev A 10/26: https://www.ers-online.co.uk/files/products/files/pa45-accessories-guide-reva-1026-final.pdf
- Konfiguracje i zestawy PN: https://www.jarltech.com/en/brady-pa45
- Zlecone źródło porównawcze: https://bcmarket.pl/-drukarki-przenosne/18812-przenosna-drukarka-honeywell-pa45s-pa45s0000b12.html — URL dotyczy S, karta przedstawia L. Nie kopiowano opisu.

## Rozstrzygnięte rozbieżności
- Poprawne linerless: PA45S0001D02 i PA45L0001D02. Screenshot powtarza PN standardowych wersji.
- Pamięć 512 MB SDRAM / 4 GB Flash, nie 256/512 MB z BCMarket.
- Upadek 1,8 m według tabeli technicznej, nie 2 m z hasła marketingowego.
- Temperatura −20°C według strony producenta; PDF ma błędne 20°C obok −4°F.
- Rozróżniono średnicę rolki, szerokość papieru i szerokość nadruku.
- Nie przeniesiono opcji RFID/odklejaka na sześć konfiguracji bez tych elementów.
- Akcesoria: natywne obrazy osadzone w oryginalnym PDF, odtworzono maski; bez sztucznego powiększania. Zdjęcia drukarki: aktualna biblioteka producenta Scene7 (brady-ips-pa45-image-1-10, image-4-11).

## SEO, AEO i GEO
Opis własny: pierwsze zdania definiują produkt i ograniczenia, porównanie S/L, sześć rozróżnionych PN, 12 konkretnych pytań. Sekcje opis/specyfikacja/akcesoria/FAQ zgodne z istniejącymi komponentami. Zawartość zestawu i wymagany zasilacz/przewód opisane osobno. JSON-LD z istniejącego generatora ProductGroup + warianty i oferty brutto; FAQ odpowiada widocznej treści. Brak wymyślonych wdrożeń, recenzji, ocen lub obietnic cytowania przez AI. Ceny nie są zaszyte w akapitach. Karta w kategorii mobilnej i termicznej, linki do porównywalnych drukarek, local PDF i llms.txt. llms.txt nie jest traktowany jako czynnik gwarantujący widoczność.

Dokumenty pobrano 2026-12-11, oryginały publikowane na domenie TAKMA. Pełne odpowiedzi cen zapisane w stock-public.json i accessory-stock-public.json; to wyłącznie publiczne ceny sprzedaży.

## Kontrola przed publikacją
- TypeScript bez błędów; katalog 33 nowych kart / 13 wariantów / 30 nowych akcesoriów: kompletne linki, zasoby i poprawne sygnatury pięciu PDF.
- Chrome, istniejąca karta: desktop i emulacja 390 × 844. Brak przepełnienia dokumentu na PA45, HC201 i HC501. Tabela PA45 1216 px w kontenerze 1216 px; wszystkie sześć PN dostępne po rozwinięciu wariantów niedostępnych. Mobilnie istniejący układ kart wariantów.
- Oddzielna sekcja Akcesoria: 4 → 14 → 4 (PA45), 4 → 28 → 4 (HC501). FAQ i dokumenty za akcesoriami i podobnymi produktami.
- Zdjęcia kategorii: pole 298,7 × 224 px dla PA45 i trzech referencji RP4f, ZQ521, RJ-4230B. HC201/HC501 to samo pole; stare HC20/HC50 mają istniejącą transformację 0,855. Źródłowe obiekty PA45 87,5% szerokości / 71,9% wysokości, referencje: RP4f 56,1/72,1%, ZQ521 82,5/84,6%, RJ-4230B 69,5/74,4%. Nowe HC po korekcie marginesów około 90% wysokości, bez zmiany wspólnych komponentów.
- Lokalny dostęp do stanów ma błędy istniejącej bazy/cache. Ceny wszystkich 13 nowych PN potwierdzone oddzielnie przez publiczne produkcyjne API TAKMA. Po wdrożeniu wymagane sprawdzenie SSR i ofert na produkcji.

## Kontrola produkcji i filtrów
Pierwsze wdrożenie 7e570ef8: 33 adresy HTTP 200, wszystkie 13 wariantów w ProductGroup z cenami brutto zgodnymi z publicznym API, FAQ 12 / 11 / 12, 5 oryginalnych PDF HTTP 200 i application/pdf, sitemap i kategorie z nowymi kartami, zachowana trasa magazynu administratora. W Chrome sprawdzono produkcyjne zdjęcia kategorii i kafelki porównawcze (HC201 obok HC20 i HC50: wspólna linia tytułów, pełne obrazy; PA45 porównany z RP4f, ZQ521 i RJ-4230B).

Dodatkowo wykryto ręczne listy w filtrach: nowe HC dopisano do obu opcji łączności i alarmu, dodano rodzinę akcesoriów HC201/HC501 z granicą słowa (bez pomylenia z HC20), PA45 do filtrów producenta i zgodnych dodatków. Nazwy pól specyfikacji dostosowano do istniejących reguł bez zmiany parametrów. Sprawdzono rzeczywistą funkcję productValues z komponentu: nowe HC w filtrach 6 cali, sieć, Wi-Fi 7, skaner, upadki, IP68 i temperatura; PA45 w filtrach Brady, 4 cale, Wi-Fi, NFC, IP54 i 1,8 m; wszystkie 28 / 14 akcesoriów w filtrach zgodności. TypeScript: OK.
