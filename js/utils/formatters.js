const MONTH_NAMES_FULL = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const MONTH_NAMES_SHORT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
];

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL'
});

const numberFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

export function formatCurrency(centavos) {
  const value = Number.isFinite(centavos) ? centavos / 100 : 0;
  return brlFormatter.format(value);
}

export function formatCentsForInput(centavos) {
  const value = Number.isFinite(centavos) ? centavos / 100 : 0;
  return numberFormatter.format(value);
}

/**
 * Converte texto monetário brasileiro ou decimal ("1.250,50", "250.5", "R$ 200,00", "-50,00")
 * para inteiro em centavos. Retorna NaN se inválido.
 */
export function parseCurrencyToCents(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.round(raw * 100);
  }
  if (typeof raw !== 'string') return NaN;
  const cleaned = raw
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned) return NaN;

  let normalized = cleaned;
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Ex: 1.250,50 -> 1250.50 (ou 1,250.50 se ponto for o último)
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    normalized = cleaned.replace(',', '.');
  } else if (hasDot) {
    // Se tiver mais de um ponto (ex: 1.000.000), trata como separador de milhar
    const dotCount = (cleaned.match(/\./g) || []).length;
    if (dotCount > 1) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return NaN;
  return Math.round(parsed * 100);
}

export function formatDateBR(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatDateShortBR(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}`;
}

export function formatDateTimeBR(isoDateTime) {
  if (!isoDateTime) return '';
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return String(isoDateTime);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} às ${hh}:${min}`;
}

export function formatMonthYear(ano, mes) {
  const name = MONTH_NAMES_FULL[(mes - 1) % 12] || '';
  return `${name} / ${ano}`;
}

export function formatMonthYearShort(ano, mes) {
  const name = MONTH_NAMES_SHORT[(mes - 1) % 12] || '';
  return `${name}/${ano}`;
}

export function formatCompetenciaInput(ano, mes) {
  if (!ano || !mes) return '';
  return `${String(mes).padStart(2, '0')}/${ano}`;
}

/**
 * Aceita "MM/AAAA" ou "AAAA-MM" e retorna { ano, mes } ou null.
 */
export function parseMonthYearInput(value) {
  if (!value || !String(value).trim()) return null;
  const trimmed = String(value).trim();

  let match = trimmed.match(/^(\d{4})-(\d{1,2})$/);
  if (match) {
    const ano = Number(match[1]);
    const mes = Number(match[2]);
    if (ano >= 1900 && ano <= 2200 && mes >= 1 && mes <= 12) {
      return { ano, mes };
    }
    return null;
  }

  match = trimmed.match(/^(\d{1,2})\/(\d{4})$/);
  if (match) {
    const mes = Number(match[1]);
    const ano = Number(match[2]);
    if (ano >= 1900 && ano <= 2200 && mes >= 1 && mes <= 12) {
      return { ano, mes };
    }
  }
  return null;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
