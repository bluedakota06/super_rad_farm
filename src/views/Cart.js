import React, { useState } from 'react';
import Pic from '../components/Pic';
import Stepper from '../components/Stepper';
import { useApp } from '../context/AppContext';
import { BY, MK, PAYK, feeFor, sub } from '../lib/logic';
import { count, money, nextDow } from '../lib/util';

export default function Cart() {
  const { S, go, discard, rmmiss, setForm, placeOrder, busy, i18n: { t, nameL, unitL, nice, mT, mS } } = useApp();
  const [err, setErr] = useState('');
  const f = S.form;
  const items = Object.entries(S.cart).filter(([k, q]) => q > 0 && BY(S, k));
  const miss = Object.keys(S.miss || {}).filter(k => BY(S, k));
  const ed = S.editing && S.orders.find(o => o.id === S.editing);

  if (!items.length && !miss.length && !ed) {
    return (
      <section className="view" id="v-order">
        <div className="panel empty">
          <h2 className="h2">{t('cart_empty')}</h2><p>{t('cart_empty_p')}</p>
          <button type="button" className="add" style={{ maxWidth: 260 }} onClick={() => go('browse')}>{t('browse_btn')}</button>
        </div>
      </section>
    );
  }

  const s = sub(S, S.cart), fee = feeFor(f.method, s);
  const ids = [...new Set([...items.map(([k]) => k), ...miss])];
  const submit = async e => { e.preventDefault(); setErr((await placeOrder()) || ''); };

  return (
    <section className="view" id="v-order">
      {ed && (
        <div className="banner">
          <span><b>{t('editing', { n: ed.id })}</b> {t('editing_p')}</span>
          <button type="button" className="ghost" onClick={discard}>{t('discard')}</button>
        </div>
      )}
      <div className="cols">
        <div className="panel">
          <h2 className="h2">{ed ? t('order_items') : t('your_cart')}</h2>
          {ids.length ? ids.map(k => {
            const p = BY(S, k), q = S.cart[k] || 0, m = (S.miss || {})[k];
            return (
              <div key={k} className={'line' + (m && !q ? ' na' : '')}>
                <Pic p={p} />
                <span className="nm">
                  {nameL(p)}<small>{money(p.price)} / {unitL(p.unit)}</small>
                  {m ? (q > 0
                    ? <em>{t('partial', { n: q, w: m.want })}</em>
                    : <><em>{t('na_week')}</em><small>{t('na_was', { w: m.want })}</small></>) : null}
                  {m && !q ? <button type="button" className="linkb" onClick={() => rmmiss(k)}>{t('remove')}</button> : null}
                </span>
                <Stepper id={k} q={q} label="" />
              </div>
            );
          }) : <p className="desc">{t('no_items_cancel')}</p>}
          <div className="sum">
            <span>{t('subtotal', { n: count(S.cart) })}</span><span>{money(s)}</span>
            <span>{MK[f.method].fee ? t('delivery') : t('pickup_l')}</span><span>{fee ? money(fee) : t('free')}</span>
            <span className="tot">{t('total')}</span><span className="tot">{money(s + fee)}</span>
          </div>
          <button type="button" className="ghost" style={{ marginTop: 14 }} onClick={() => go('browse')}>{t('add_more')}</button>
        </div>

        <form className="panel" id="of" noValidate onSubmit={submit}>
          <h2 className="h2">{t('checkout')}</h2>
          <div className="two">
            <div><label htmlFor="fName">{t('name')}</label><input id="fName" autoComplete="name" value={f.name} onChange={e => setForm({ name: e.target.value })} /></div>
            <div><label htmlFor="fPhone">{t('phone')}</label><input id="fPhone" type="tel" autoComplete="tel" value={f.phone} onChange={e => setForm({ phone: e.target.value })} /></div>
          </div>
          <label>{t('method')}</label>
          <div className="opts">
            {Object.keys(MK).map(k => (
              <label key={k} className={'opt' + (f.method === k ? ' on' : '')}>
                <input type="radio" name="method" value={k} checked={f.method === k} onChange={() => setForm({ method: k })} />
                <span><b>{mT(k)}</b><small>{mS(k)} · {nice(nextDow(MK[k].dow))}</small></span>
              </label>
            ))}
          </div>
          <label>{t('payment')}</label>
          <div className="two" style={{ gap: '8px 12px' }}>
            {PAYK.map(k => (
              <label key={k} className={'opt' + (f.pay === k ? ' on' : '')}>
                <input type="radio" name="pay" value={k} checked={f.pay === k} onChange={() => setForm({ pay: k })} />
                <span><b>{t(k)}</b><small>{t(k + '_s')}</small></span>
              </label>
            ))}
          </div>
          <label htmlFor="fNotes">{t('instr')}</label>
          <textarea id="fNotes" placeholder={t('instr_ph')} value={f.notes} onChange={e => setForm({ notes: e.target.value })} />
          <p className="sample">{t('text_note')}</p>
          <p className="err" id="ferr" hidden={!err}>{err}</p>
          <button className="big" type="submit" disabled={busy > 0}>{ed ? t('save_ord', { n: ed.id }) : t('place', { t: money(s + fee) })}</button>
        </form>
      </div>
    </section>
  );
}
