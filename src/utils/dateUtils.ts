// UTC-safe date formatting utilities
// These avoid timezone issues between SSR (UTC) and client (local timezone)

const monthsPtBR = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const monthsShortPtBR = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function formatDateYMD(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function formatDateDMY(date: Date): string {
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

export function formatDateDM(date: Date): string {
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthYear(date: Date): string {
  return `${monthsPtBR[date.getMonth()]}/${date.getFullYear()}`;
}

export function formatMonthShortYear(date: Date): string {
  return `${monthsShortPtBR[date.getMonth()]}/${date.getFullYear()}`;
}

export function formatMonthShort(date: Date): string {
  return monthsShortPtBR[date.getMonth()];
}