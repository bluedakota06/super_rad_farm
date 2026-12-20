import React from 'react';
import { useApp } from '../context/AppContext';
import { KC, smsOf, summary } from '../lib/logic';
import { money } from '../lib/util';
import { W } from '../data/words';

const Pin = ({ c }) => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    {c === 'x' ? <path d="M6 6l12 12M18 6 6 18" />
      : c === 'w' ? <><path d="M12 7v6M12 17h.01" /><circle cx="12" cy="12" r="9" /></>
        : <><path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></>}
  </svg>
);

/* "Pickup" tab: the messages (and text-message previews) the farm sends about each order. */
export default function Pickup() {
  const { S, i18n } = useApp();
  const { t, nice, mW, mTime, LOC } = i18n;
  if (!S.msgs.length) {
    return <section className="view" id="v-pickup"><div className="panel empty"><h2 className="h2">{t('no_msgs')}</h2><p>{t('no_msgs_p')}</p></div></section>;
  }
  return (
    <section className="view" id="v-pickup">
      <h2 className="h2">{t('pickup_msgs')}</h2>
      {S.msgs.map((m, idx) => {
        const c = KC[m.kind] || '';
        const title = t(m.kind === 'ready' ? (m.method === 'door' ? 'k_ready_d' : 'k_ready_p') : 'k_' + m.kind, { n: m.id });
        const it = summary(S, i18n, m.items || {});
        let body;
        if (m.kind.charAt(0) === 'd' && W.en['b_' + m.kind]) {
          body = <p>{t('b_' + m.kind, { a: m.addr, w: m.win, f: money(m.fee || 0) })}{m.note ? <><br />{t('farm_note_l')}: {m.note}</> : null}</p>;
        } else if (m.kind === 'cancelled' || m.kind === 'declined') {
          body = <p>{t(m.kind === 'cancelled' ? 'm_cancel' : 'm_decl')}{m.note ? ' ' + t('farm_note_l') + ': ' + m.note : ''}</p>;
        } else {
          body = (
            <dl className="kv">
              <dt>{t(m.method === 'door' ? 'd_date' : 'p_date')}</dt><dd>{nice(m.date)}, {m.win || mTime(m.method)}</dd>
              <dt>{t('location')}</dt><dd>{m.method === 'door' && m.addr ? m.addr : mW(m.method)}</dd>
              <dt>{t('items')}</dt><dd>{it || t('none')}</dd>
              <dt>{t('total')}</dt><dd>{money(m.total)} · {t(m.pay)}</dd>
              {m.notes ? <><dt>{t('your_note')}</dt><dd>{m.notes}</dd></> : null}
              {m.note ? <><dt>{t('farm_note_l')}</dt><dd>{m.note}</dd></> : null}
              {m.sub ? <><dt>{t('substitute')}</dt><dd>{m.sub}</dd></> : null}
              <dt>{t('from_the_farm')}</dt><dd>{t(m.method === 'door' ? 'door_tip' : 'stall_tip')}</dd>
            </dl>
          );
        }
        return (
          <article className="panel msg" key={m.at + '-' + m.kind + '-' + idx}>
            <div className={'pin ' + c}><Pin c={c} /></div>
            <div>
              <h3>{title}</h3>
              <time>{new Date(m.at).toLocaleString(LOC(), { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>
              {body}
              <div className="sms"><b>{t('sms_to', { p: m.to || '' })}</b>{smsOf(S, i18n, m)}</div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
