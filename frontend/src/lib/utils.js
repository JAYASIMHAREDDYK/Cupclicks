import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function formatDurationMs(ms) {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1000) return `${ms} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return `${mins}m ${rem}s`;
}

export function formatMonthsAsYears(months) {
  if (months === null || months === undefined) return 'Unknown';
  if (months === 0) return '0 yrs';
  const years = months / 12;
  if (years < 1) return `${months} mo`;
  return `${years.toFixed(1)} yrs (${months} mo)`;
}

export function formatPercent(fraction) {
  if (fraction === null || fraction === undefined || Number.isNaN(fraction)) {
    return 'Not Evaluated';
  }
  return `${(fraction * 100).toFixed(1)}%`;
}

export const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#fffdf9',
  border: '1px solid rgba(234, 154, 98, 0.5)',
  borderRadius: '12px',
  boxShadow: '0 12px 32px -12px rgba(161, 98, 55, 0.22)',
  color: '#1c1917',
  fontSize: '12px',
};
