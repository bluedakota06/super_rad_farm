/* Small date, money and counting helpers. Safe to run in the browser and in Node. */
import { FARM_TZ } from './config';

export const money = n => '$' + n.toFixed(2);
export const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

/* Midnight of today's date in the farm's time zone, as a Date whose local year/month/day equal that date. */
export const today = () => {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: FARM_TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date()).split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const plus = n => { const d = today(); d.setDate(d.getDate() + n); return ymd(d); };
export const nextDow = dow => { const d = today(); do d.setDate(d.getDate() + 1); while (d.getDay() !== dow); return ymd(d); };
export const count = o => Object.values(o).reduce((a, b) => a + b, 0);
