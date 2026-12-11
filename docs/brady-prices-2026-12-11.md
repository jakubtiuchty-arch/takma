# Ceny Brady — 11 grudnia 2026

- 4765 wycenionych numerów PN na 609 kartach.
- 1529 PN: cena o 1% poniżej najniższej porównywalnej oferty netto.
- 3236 PN: brak porównywalnej oferty, standardowy narzut sklepu 10% na koszt zakupu.
- Koszt zakupu sprawdzony dla każdego wycenionego PN. Żadna cena sprzedaży nie jest niższa od kosztu.
- 345 PN pozostaje na zapytanie: 343 bez bieżącego wpisu w cenniku i 2 bez potwierdzonych warunków handlowych.
- Termin zgodny z poleceniem właściciela: „Dostępny — termin realizacji 7–14 dni”. Nie deklarujemy liczby sztuk w magazynach PL/EU.

## Źródła i jednostki

Cennik „Brady Pricelist Poland October 2026.xlsx”, arkusz „Pricelist October 2026”; warunki handlowe przekazane przez właściciela 11 grudnia. Kurs NBP EUR/PLN: 4,4515, tabela 240/A/NBP/2026 z 10 grudnia.

Publiczne oferty konkurencji: https://labelmarket-brady-sklep.pl/ oraz https://adva-sklep.pl/. Odczytano i zweryfikowano 2028 ofert przez publiczne API tych sklepów. Dopasowanie po numerze artykułu i PN; osiem sprzecznych dopasowań odrzucono. Użyto bieżącej ceny netto oferty możliwej do zamówienia. Cena dotyczy całego SKU/opakowania; nie jest dzielona przez liczbę etykiet, rolek ani kaset.

Cennik, rabaty, koszty zakupu i szczegółowy audyt są przechowywane poza repozytorium i frontendem. `src/data/brady-sale-prices.json` zawiera wyłącznie ceny sprzedaży oraz terminy realizacji. Kolejna aktualizacja wymaga ponownego porównania ofert i kosztu zakupu.

## Działanie

`brady-offers.ts` udostępnia te same ceny dla katalogu, SSR/JSON-LD, API, koszyka i feedów. Niewycenione warianty zachowują `quoteOnly`; nie otrzymują ceny z innego wariantu. Dostępność zamówienia oznacza `supplierOrder`, przy zerowych stanach fizycznych. Ceneo otrzymuje termin 14 dni, Merchant Center zakres przygotowania 7–14 dni. Pozostałe źródła i marki zachowują dotychczasowe reguły.

## Kontrola

- Kontrola wszystkich cen względem kosztu zakupu i audytu wyceny.
- `node scripts/test-brady-offers.cjs`: VAT, dostępność bez fikcyjnego stanu, niepełne rodziny, zachowanie innych marek i mieszane zapytania API.
- Regresja cache, terminali Zebra, Newland i dostępności Jarltech.
- TypeScript, lint zmienionych komponentów i build produkcyjny.
- Kontrola wizualna kart M210/M610 oraz dodania M210 do koszyka.
- Kontrola całego publicznego API: 4765/4765 cen, zerowe stany fizyczne, brak pól zakupu.
- SSR i cena brutto w schema: M210, M61-R6010, M21-750-499; zgodne ceny i terminy obu feedów.
- W karcie głowicy Wraptor poprawiono identyfikator z opisu części na numer artykułu Brady `060704`.
- Nagłówek ceny minimalnej kategorii nakłada bieżące oferty Brady poza godzinnym cache'em dystrybutorów; kontrola lokalna: od 446 zł.
