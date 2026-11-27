// Единые правила расчёта НДС для заказов, документов и PDF.
//
// Режимы (vat_mode):
//   'none'     — без НДС: цены и итог как введены.
//   'included' — цена УЖЕ с НДС: итог = сумма позиций, НДС выделяется
//                «в том числе» (сумма × 16 / 116). Итог не растёт.
//   'on_top'   — НДС начисляется сверху: итог = сумма позиций × 1.16.
//                (так раньше работала галочка «Учитывать НДС»)

const VAT_RATE = 16; // стандартная ставка НДС в Казахстане с 1 января 2026
const MODES = ['none', 'included', 'on_top'];

const r2 = n => Math.round(n * 100) / 100;

// Режим из тела запроса; старые клиенты присылают только vatIncluded
function modeFromBody(body = {}) {
  if (MODES.includes(body.vatMode)) return body.vatMode;
  return body.vatIncluded ? 'on_top' : 'none';
}

// Режим из строки БД (для старых записей без vat_mode)
function modeFromRow(r) {
  if (MODES.includes(r.vat_mode) && r.vat_mode !== 'none') return r.vat_mode;
  return r.vat_included ? 'on_top' : 'none';
}

function baseSum(items) {
  return items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
}

function computeAmount(items, mode) {
  const base = baseSum(items);
  return mode === 'on_top' ? r2(base * (1 + VAT_RATE / 100)) : r2(base);
}

// Итоговая разбивка: сумма без НДС и сумма НДС
function vatTotals(amount, mode, rate = VAT_RATE) {
  if (mode === 'none') return { baseAmount: amount, vatAmount: 0 };
  // И для 'included', и для 'on_top' amount — итог с НДС
  const vatAmount = r2(amount * rate / (100 + rate));
  return { baseAmount: r2(amount - vatAmount), vatAmount };
}

// Разбивка одной позиции
function lineVat(it, mode, rate = VAT_RATE) {
  const price = Number(it.price) || 0, qty = Number(it.qty) || 0;
  if (mode === 'included') {
    const sumWithVat = r2(qty * price);
    const vat = r2(sumWithVat * rate / (100 + rate));
    return { priceWithVat: price, priceNoVat: r2(price / (1 + rate / 100)), sumWithVat, vat, base: r2(sumWithVat - vat) };
  }
  if (mode === 'on_top') {
    const base = qty * price;
    const sumWithVat = r2(base * (1 + rate / 100));
    return { priceWithVat: r2(price * (1 + rate / 100)), priceNoVat: price, sumWithVat, vat: r2(sumWithVat - base), base };
  }
  return { priceWithVat: price, priceNoVat: price, sumWithVat: r2(qty * price), vat: 0, base: r2(qty * price) };
}

// Поля НДС для ответа API
function vatFields(amount, mode) {
  return { vatMode: mode, vatIncluded: mode !== 'none', vatRate: VAT_RATE, ...vatTotals(amount, mode) };
}

module.exports = { VAT_RATE, MODES, modeFromBody, modeFromRow, computeAmount, vatTotals, lineVat, vatFields };
