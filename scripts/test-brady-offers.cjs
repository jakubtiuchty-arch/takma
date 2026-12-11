const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const ts = require(process.cwd() + '/node_modules/typescript');
const fixture = { 'TEST-BRADY-A': { priceNetto: 100, delivery: '7-14' }, 'TEST-BRADY-B': { priceNetto: 80.75, delivery: '30' }, 'TEST-BRADY-C': { priceNetto: -2, delivery: '7-14' } };
const jsonPath = require.resolve(process.cwd() + '/src/data/brady-sale-prices.json');
require.cache[jsonPath] = { id: jsonPath, filename: jsonPath, loaded: true, exports: fixture };
require.extensions['.ts'] = (m,p) => m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText,p);
const { getBradyStock, getBradyOffer, getBradyCatalogStock, withBradyOffers } = require(process.cwd() + '/src/lib/brady-offers.ts');
const { jestNaStanie } = require(process.cwd() + '/src/lib/licencje.ts');
const p = { manufacturerId:'brady', quoteOnly:true, availability:'unavailable', specifications:[], variants:[{partNumber:'TEST-BRADY-A',attributes:{},availability:'unavailable'},{partNumber:'TEST-BRADY-B',attributes:{},availability:'unavailable'},{partNumber:'UNPRICED',attributes:{},availability:'unavailable'}] };
const changed = withBradyOffers(p);
assert.equal(changed.priceFrom, 80.75); assert.equal(changed.quoteOnly,false); assert.equal(changed.variants[2].quoteOnly,true);
assert.equal(p.quoteOnly,true); assert.equal(p.variants[0].priceFrom,undefined);
assert.equal(getBradyOffer(' test-brady-a ').priceNetto,100); assert.equal(getBradyOffer('TEST-BRADY-C'),undefined);
const stock = getBradyStock('TEST-BRADY-A');
assert.equal(stock.priceBrutto,123); assert.equal(stock.totalStock,0); assert.equal(stock.stockPL,0); assert.equal(stock.stockDE,0); assert.equal(jestNaStanie(stock),true);
assert.equal(stock.deliveryText,'Dostępny — termin realizacji 7–14 dni'); assert.equal('ingramPrice' in stock,false);
assert.equal(getBradyStock('TEST-BRADY-B').deliveryText,'Dostępny — termin realizacji 30 dni');
assert.equal(getBradyCatalogStock(changed).length,3); assert.equal(getBradyCatalogStock(changed)[2].price,undefined);
assert.equal(withBradyOffers({...p, manufacturerId:'zebra'}).quoteOnly,true);
assert.equal(jestNaStanie({stockPL:0,stockDE:0}),false); assert.equal(jestNaStanie({stockPL:2,stockDE:0}),true);
assert.equal(jestNaStanie({stockPL:0,stockDE:0,electronicLicense:true}),true);
console.log('PASS: prices, partial catalog, unpriced variants, VAT, supplier fulfillment, zero warehouse stock and existing stock rules');

// Ten sam punkt wejścia, którego używa /api/stock. Czyste zamówienie Brady omija
// integracje; w mieszanym żądaniu pozostałe oferty zachowują własną cenę i stan.
const vm = require('node:vm');
async function verifyUnifiedStock() {
  let databaseReads = 0;
  const other = { partNumber:'OTHER', found:true, price:950, priceBrutto:1168.5, stockPL:3, stockDE:0, inDelivery:0, totalStock:3, availability:'available', deliveryText:'Dostępny', lastSync:new Date() };
  const unexpected = () => { throw new Error('Unexpected supplier request'); };
  const mocks = {
    './brady-offers': { getBradyStock },
    '@/lib/ingram': { lookupStock: unexpected }, '@/lib/bluestar': { lookupStock: unexpected }, '@/lib/jarltech': { lookupStock: unexpected },
    '@/lib/db': { prisma: { stockCache:{findMany:async()=>{databaseReads++;return [other];}}, jarltechStockCache:{findMany:async()=>[]} } },
    '@/data/transfer-ribbon-products': { isRibbonPN:()=>false },
    '@/lib/sato-karton': { czyKartonowySato:()=>false, przeliczCeneSato:x=>x },
    '@/data/products': { products:[], isLabelPN:()=>false, getCatalogNetPrice:()=>undefined },
    '@/data/rfid-label-products': { rfidLabelPartNumbers:new Set() },
    '@/lib/stock-overrides': { applyStockOverrides:x=>x, MANUAL_STOCK_OVERRIDES:new Map() },
    '@/lib/price-selection': {},
    '@/lib/zebra-terminal-catalog': { zebraTerminalPartNumbers:new Set(),stockCacheMaxAge:(_,age)=>age },
    '@/lib/zebra-terminal-pricing': {},
    '@/lib/ceny-pochodne': { dopiszCenyPochodne:x=>x,mapaKartonow:()=>new Map(),numeryPlanowSerwisowych:()=>new Set() },
    '@/lib/licencje-katalog': { nalozRegulyLicencji:()=>{} },
  };
  const code = ts.transpileModule(fs.readFileSync('src/lib/unified-stock.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports = {};
  vm.runInNewContext(code,{exports,require:id=>{assert.ok(id in mocks,id);return mocks[id];},console:{log(){},warn(){},error(){}},setTimeout,clearTimeout,Headers,AbortSignal,process:{env:{}}});
  const only = await exports.lookupUnifiedStock(['TEST-BRADY-A','TEST-BRADY-B']);
  assert.equal(only.status,200);assert.equal(databaseReads,0);assert.equal(only.body.results.length,2);
  const mixed = await exports.lookupUnifiedStock(['TEST-BRADY-B','OTHER','TEST-BRADY-A'],false,{tylkoCache:true});
  assert.equal(databaseReads,1);assert.equal(mixed.body.results.length,3);
  assert.equal(mixed.body.results.map(r=>r.partNumber).join(','),'TEST-BRADY-B,OTHER,TEST-BRADY-A');
  assert.equal(mixed.body.results[0].price,80.75);assert.equal(mixed.body.results[0].supplierOrder,true);
  assert.equal(mixed.body.results[1].price,950);assert.equal(mixed.body.results[1].stockPL,3);
  assert.equal(mixed.body.results[2].totalStock,0);
  console.log('PASS: unified API — no supplier/database calls for Brady; mixed requests preserve other offers');
}
verifyUnifiedStock().catch(error=>{console.error(error);process.exitCode=1;});
