import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCurrency,
  parseCurrencyToCents,
  formatDateBR,
  formatMonthYear,
  parseMonthYearInput,
  escapeHtml
} from '../js/utils/formatters.js';
import {
  diffDaysInclusive,
  addMonths,
  overlapDaysInMonth,
  getCalendarWeeks,
  parseISODateParts
} from '../js/utils/date-utils.js';

test('parseCurrencyToCents converte formatos brasileiros e decimais corretamente', () => {
  assert.equal(parseCurrencyToCents('200,00'), 20000);
  assert.equal(parseCurrencyToCents('1.250,50'), 125050);
  assert.equal(parseCurrencyToCents('R$ 1.250,50'), 125050);
  assert.equal(parseCurrencyToCents('-320,00'), -32000);
  assert.equal(parseCurrencyToCents('250.75'), 25075);
  assert.equal(parseCurrencyToCents('0'), 0);
  assert.ok(Number.isNaN(parseCurrencyToCents('abc')));
});

test('formatCurrency e formatters de data/mês', () => {
  assert.match(formatCurrency(125050), /1\.250,50/);
  assert.equal(formatDateBR('2026-03-08'), '08/03/2026');
  assert.equal(formatMonthYear(2026, 3), 'Março / 2026');
  assert.deepEqual(parseMonthYearInput('02/2028'), { ano: 2028, mes: 2 });
  assert.deepEqual(parseMonthYearInput('2028-02'), { ano: 2028, mes: 2 });
  assert.equal(parseMonthYearInput('13/2028'), null);
  assert.equal(escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
});

test('date-utils: intervalos inclusivos, virada de ano, sobreposição e semanas do calendário', () => {
  assert.equal(diffDaysInclusive('2026-01-30', '2026-02-03'), 5);
  assert.equal(diffDaysInclusive('2026-03-10', '2026-03-10'), 1);
  assert.equal(diffDaysInclusive('2026-03-10', '2026-03-09'), 0);

  assert.deepEqual(addMonths(2026, 12, 1), { ano: 2027, mes: 1 });
  assert.deepEqual(addMonths(2026, 1, -1), { ano: 2025, mes: 12 });

  // Interseção de aula que cruza janeiro e fevereiro
  assert.equal(overlapDaysInMonth('2026-01-30', '2026-02-03', 2026, 1), 2);
  assert.equal(overlapDaysInMonth('2026-01-30', '2026-02-03', 2026, 2), 3);
  assert.equal(overlapDaysInMonth('2026-01-30', '2026-02-03', 2026, 3), 0);

  // Datas inválidas
  assert.equal(parseISODateParts('2026-02-30'), null);
  assert.ok(parseISODateParts('2026-02-28'));

  // Grade do calendário sempre começa no domingo e termina no sábado
  const weeks = getCalendarWeeks(2026, 3);
  assert.ok(weeks.length >= 4 && weeks.length <= 6);
  for (const w of weeks) {
    assert.equal(w.days.length, 7);
  }
});
