/* Language helpers. makeI18n('en' | 'zh') returns the translation function and the label/date formatters. */
import { W, CAT_ZH, UNIT_ZH, FRESH_ZH, ZH } from '../data/words';
import { parse } from './util';

export function makeI18n(LANG) {
  const t = (k, v) => {
    let s = W[LANG][k] != null ? W[LANG][k] : W.en[k];
    if (typeof s === 'string' && v) s = s.replace(/\{(\w+)\}/g, (_, x) => (v[x] != null ? v[x] : ''));
    return s;
  };
  const LOC = () => (LANG === 'zh' ? 'zh-CN' : undefined);
  const zh = LANG === 'zh';
  return {
    LANG, t, LOC,
    catL: c => (zh && CAT_ZH[c]) || c,
    unitL: u => (zh && UNIT_ZH[u]) || u,
    freshL: f => (zh && FRESH_ZH[f]) || f,
    nameL: p => (p ? (zh && ZH[p.id] && p.name === p.en0 ? ZH[p.id][0] : p.name) : ''),
    descL: p => (zh && ZH[p.id] && p.desc === p.d0 ? ZH[p.id][1] : p.desc),
    noteL: p => (zh && ZH[p.id] && p.note === p.n0 ? ZH[p.id][2] : p.note),
    nice: s => parse(s).toLocaleDateString(LOC(), { weekday: 'long', month: 'short', day: 'numeric' }),
    short: s => parse(s).toLocaleDateString(LOC(), { weekday: 'short', month: 'short', day: 'numeric' }),
    mT: k => t('m_' + k),
    mS: k => t('m_' + k + '_s'),
    mW: k => t('w_' + k),
    mTime: k => t('t_' + k),
    mReady: k => t(k === 'door' ? 'r_door' : 'r_pick'),
    mDone: k => t(k === 'door' ? 'd_door' : 'd_pick'),
  };
}
