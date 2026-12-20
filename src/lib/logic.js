/* Order rules (shared with the server) plus the helpers that only make sense on screen. */
import { W, FARM } from '../data/words';
import { money } from './util';
import { arranged, BY } from '../shared/rules';

export * from '../shared/rules';

export const oTime = (o, i18n) => (arranged(o) && o.dreq.window ? o.dreq.window : i18n.mTime(o.method));

export const summary = (S, i18n, items) =>
  Object.entries(items).filter(([, q]) => q > 0).map(([k, q]) => {
    const p = BY(S, k);
    return `${q} ${p ? i18n.unitL(p.unit) : ''} ${p ? i18n.nameL(p) : k}`;
  }).join(i18n.LANG === 'zh' ? '，' : ', ');

/* The text-message preview shown under each pickup message. */
export function smsOf(S, i18n, m) {
  const { t, LANG, short, mW, mTime } = i18n;
  const S2 = W[LANG].sms;
  const k = m.kind === 'ready' ? (m.method === 'door' ? 'ready_d' : 'ready_p') : m.kind === 'done' ? (m.method === 'door' ? 'done_d' : 'done_p') : m.kind;
  const v = {
    n: m.id, c: m.c, t: money(m.total), d: short(m.date), w: m.win || (m.method === 'door' ? mW('door') : mW(m.method)),
    tm: m.win || mTime(m.method), a: m.addr, f: money(m.fee || 0), i: summary(S, i18n, m.items) || t('none'),
    note: m.note ? ' ' + m.note : '', sub: m.sub ? S2.subx.replace('{x}', m.sub) : '',
  };
  return FARM + (LANG === 'zh' ? '：' : ': ') + S2[k].replace(/\{(\w+)\}/g, (_, a) => (v[a] != null ? v[a] : '')) + S2.stop;
}
