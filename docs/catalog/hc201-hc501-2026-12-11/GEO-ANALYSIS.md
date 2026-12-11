# Zebra HC201 i HC501 — kontrola kart, 2026-12-11

## Zakres
HC201: trzy PN z podanej karty BCMarket. HC501: cztery PN. Po 28 zgodnych akcesoriów; 16 nowych kart, 12 istniejących użytych ponownie bez dublowania PN. Kategorie: terminale mobilne, terminale dla służby zdrowia, akcesoria do terminali.

## Źródła
- https://www.zebra.com/us/en/products/spec-sheets/mobile-computers/healthcare/hc201.html
- https://www.zebra.com/us/en/products/spec-sheets/mobile-computers/healthcare/hc501.html
- https://www.zebra.com/us/en/support-downloads/notifications/mobile-computers-supported-android-versions.html
- https://www.jarltech.com/en/zebra-hc201
- https://www.jarltech.com/en/zebra-hc501
- https://bcmarket.pl/terminale-mobilne/18794-terminal-zebra-hc201-hc2010-0h3r4bh00-a6.html
- https://bcmarket.pl/terminale-mobilne/18800-terminal-zebra-hc501-hc501g-3h5r41h21-a6.html
- https://bcmarket.pl/terminale-mobilne/18798-terminal-zebra-hc501-hc5010-0h5r41h23-a6.html — rozróżnienie HID w H23 / bez HID w H21; funkcja i wykluczenie HID Proximity potwierdzone w karcie Zebra, przypisy 2–3.
- Oryginalny przewodnik akcesoriów Zebra, Revised November 2026; adresy trzech pobranych dokumentów w document-sources.json. PDF zachowane bez zmiany treści i opublikowane na serwerze TAKMA.

## Rozstrzygnięcia
HC201: Q-6690 2,0 GHz, 450 nitów, 16/5 MP, 6/64 albo 8/128 GB, bez True Hot Swap. HC501: 2,9 GHz, 600 nitów, 50/5 MP, 8/128 GB, True Hot Swap i Secure Element. SR500 w siedmiu konkretnych PN, brak przypisywania AC670 z ogólnej tabeli TC. Tylko PN G ma 5G. −10 do +50°C i 1,22 m na płytki na betonie, bez kopiowania parametrów TC201. Wymogi dezynfekcji według dopuszczonych środków; bez deklarowania sterylności, ochrony antybakteryjnej czy skuteczności klinicznej.

Akcesoria mają własne karty. Przewodnik potwierdza baterię, ładowarki, stacje, wymienne gniazda, klips, pasek, zaślepki, zasilacze i przewody. Klips i pasek są wzajemnie niezgodne; zestawy -1 mają zasilacz, pozostałe wymagają go osobno. Dobór dla rynku EU; regionalne wtyczki poza EU nie są polecane jako wymagane dodatki. Natywne obrazy akcesoriów z przewodnika. Dwie stacje osobiste i klips poprawione w imagegen (ostrość, białe marginesy), konstrukcja porównana z oryginałami. Zdjęcia terminali z pełnej biblioteki Jarltech, korekta marginesów imagegen bez zmiany układu karty; źródłowy kadr 95,8% wysokości, celem porównanie z HC20 i HC50 (istniejąca skala 85,5%).

## SEO / AEO / GEO
Własne opisy z identyfikacją modelu na początku, konkretne PN, porównanie HC201/HC501, specyfikacja i odpowiedzi na pytania zakupowe (11 HC201 / 12 HC501). Wskazane ograniczenia integracji HIS i funkcji Duress. Brak fikcyjnych doświadczeń wdrożeniowych i ocen. Istniejący SSR, canonical, ProductGroup, oferty brutto z API, FAQPage, sitemap. Linki do kategorii i modeli, lokalne PDF, aktualizacja llms.txt. Brak gwarancji pozycji lub cytowania przez modele AI.

## Kontrola przed publikacją
- TypeScript bez błędów; katalog 33 nowych kart / 13 wariantów / 30 nowych akcesoriów: kompletne linki, zasoby i poprawne sygnatury pięciu PDF.
- Chrome, istniejąca karta: desktop i emulacja 390 × 844. Brak przepełnienia dokumentu na PA45, HC201 i HC501. Tabela PA45 1216 px w kontenerze 1216 px; wszystkie sześć PN dostępne po rozwinięciu wariantów niedostępnych. Mobilnie istniejący układ kart wariantów.
- Oddzielna sekcja Akcesoria: 4 → 14 → 4 (PA45), 4 → 28 → 4 (HC501). FAQ i dokumenty za akcesoriami i podobnymi produktami.
- Zdjęcia kategorii: pole 298,7 × 224 px dla PA45 i trzech referencji RP4f, ZQ521, RJ-4230B. HC201/HC501 to samo pole; stare HC20/HC50 mają istniejącą transformację 0,855. Źródłowe obiekty PA45 87,5% szerokości / 71,9% wysokości, referencje: RP4f 56,1/72,1%, ZQ521 82,5/84,6%, RJ-4230B 69,5/74,4%. Nowe HC po korekcie marginesów około 90% wysokości, bez zmiany wspólnych komponentów.
- Lokalny dostęp do stanów ma błędy istniejącej bazy/cache. Ceny wszystkich 13 nowych PN potwierdzone oddzielnie przez publiczne produkcyjne API TAKMA. Po wdrożeniu wymagane sprawdzenie SSR i ofert na produkcji.

## Kontrola produkcji i filtrów
Pierwsze wdrożenie 7e570ef8: 33 adresy HTTP 200, wszystkie 13 wariantów w ProductGroup z cenami brutto zgodnymi z publicznym API, FAQ 12 / 11 / 12, 5 oryginalnych PDF HTTP 200 i application/pdf, sitemap i kategorie z nowymi kartami, zachowana trasa magazynu administratora. W Chrome sprawdzono produkcyjne zdjęcia kategorii i kafelki porównawcze (HC201 obok HC20 i HC50: wspólna linia tytułów, pełne obrazy; PA45 porównany z RP4f, ZQ521 i RJ-4230B).

Dodatkowo wykryto ręczne listy w filtrach: nowe HC dopisano do obu opcji łączności i alarmu, dodano rodzinę akcesoriów HC201/HC501 z granicą słowa (bez pomylenia z HC20), PA45 do filtrów producenta i zgodnych dodatków. Nazwy pól specyfikacji dostosowano do istniejących reguł bez zmiany parametrów. Sprawdzono rzeczywistą funkcję productValues z komponentu: nowe HC w filtrach 6 cali, sieć, Wi-Fi 7, skaner, upadki, IP68 i temperatura; PA45 w filtrach Brady, 4 cale, Wi-Fi, NFC, IP54 i 1,8 m; wszystkie 28 / 14 akcesoriów w filtrach zgodności. TypeScript: OK.
