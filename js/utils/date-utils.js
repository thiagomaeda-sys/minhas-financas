export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function toISODate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getTodayISO(referenceDate = new Date()) {
  return toISODate(referenceDate);
}

export function getCurrentYearMonth(referenceDate = new Date()) {
  return {
    ano: referenceDate.getFullYear(),
    mes: referenceDate.getMonth() + 1
  };
}

export function parseISODateParts(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return null;
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const ano = Number(match[1]);
  const mes = Number(match[2]);
  const dia = Number(match[3]);
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    dt.getUTCFullYear() !== ano ||
    dt.getUTCMonth() !== mes - 1 ||
    dt.getUTCDate() !== dia
  ) {
    return null;
  }
  return { ano, mes, dia, utcMs: dt.getTime() };
}

export function diffDaysInclusive(startISO, endISO) {
  const s = parseISODateParts(startISO);
  const e = parseISODateParts(endISO);
  if (!s || !e) return 0;
  const diff = Math.round((e.utcMs - s.utcMs) / 86400000);
  return diff >= 0 ? diff + 1 : 0;
}

export function monthKey(ano, mes) {
  return ano * 100 + mes;
}

export function addMonths(ano, mes, delta) {
  const total = ano * 12 + (mes - 1) + delta;
  const newAno = Math.floor(total / 12);
  const newMes = ((total % 12) + 12) % 12 + 1;
  return { ano: newAno, mes: newMes };
}

export function getDaysInMonth(ano, mes) {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

export function getMonthBounds(ano, mes) {
  const lastDay = getDaysInMonth(ano, mes);
  return {
    startISO: `${ano}-${pad2(mes)}-01`,
    endISO: `${ano}-${pad2(mes)}-${pad2(lastDay)}`,
    lastDay
  };
}

export function listMonthsBetween(startAno, startMes, endAno, endMes, maxMonths = 120) {
  const result = [];
  let curAno = startAno;
  let curMes = startMes;
  const endKey = monthKey(endAno, endMes);
  let count = 0;

  while (monthKey(curAno, curMes) <= endKey && count < maxMonths) {
    result.push({ ano: curAno, mes: curMes });
    const next = addMonths(curAno, curMes, 1);
    curAno = next.ano;
    curMes = next.mes;
    count++;
  }
  return result;
}

/**
 * Calcula quantos dias do intervalo [startISO, endISO] caem dentro do mês (ano, mes).
 */
export function overlapDaysInMonth(startISO, endISO, ano, mes) {
  const { startISO: monthStart, endISO: monthEnd } = getMonthBounds(ano, mes);
  const effectiveStart = startISO > monthStart ? startISO : monthStart;
  const effectiveEnd = endISO < monthEnd ? endISO : monthEnd;
  if (effectiveStart > effectiveEnd) return 0;
  return diffDaysInclusive(effectiveStart, effectiveEnd);
}

/**
 * Retorna as semanas (arrays de 7 dias Dom..Sáb) para renderizar a grade mensal.
 */
export function getCalendarWeeks(ano, mes) {
  const firstOfMonth = new Date(Date.UTC(ano, mes - 1, 1));
  const lastOfMonth = new Date(Date.UTC(ano, mes, 0));

  const startDow = firstOfMonth.getUTCDay(); // 0 = Dom
  const gridStart = new Date(Date.UTC(ano, mes - 1, 1 - startDow));

  const endDow = lastOfMonth.getUTCDay();
  const gridEnd = new Date(Date.UTC(ano, mes - 1, lastOfMonth.getUTCDate() + (6 - endDow)));

  const weeks = [];
  const cursor = new Date(gridStart.getTime());

  while (cursor.getTime() <= gridEnd.getTime()) {
    const days = [];
    for (let i = 0; i < 7; i++) {
      const y = cursor.getUTCFullYear();
      const m = cursor.getUTCMonth() + 1;
      const d = cursor.getUTCDate();
      days.push({
        iso: `${y}-${pad2(m)}-${pad2(d)}`,
        ano: y,
        mes: m,
        dia: d,
        isCurrentMonth: y === ano && m === mes
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push({
      startISO: days[0].iso,
      endISO: days[6].iso,
      days
    });
  }
  return weeks;
}
