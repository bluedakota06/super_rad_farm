import React, { useState } from 'react';
import Pic from '../components/Pic';
import { useApp } from '../context/AppContext';
import { BY, OPEN, STEP, arranged, canReq, oTime, totalOf } from '../lib/logic';
import { money } from '../lib/util';

/* Lines for each item in an order. `showOrig` strikes through quantities the farm changed. */
export function ItemLines({ o, showOrig }) {
  const { S, i18n: { t, nameL } } = useApp();
  return Object.keys(Object.assign({}, o.orig, o.items)).map(k => {
    const p = BY(S, k), q = o.items[k] || 0, oq = (o.orig || {})[k] || 0;
    if (!p) return null;
    return (
      <div className="line" key={k}>
        <Pic p={p} />
        <span className="nm">{nameL(p)}<small>{q} × {money(p.price)}{showOrig && oq !== q ? <>{' '}<s>{t('ordered_x', { n: oq })}</s></> : null}</small></span>
        <b>{money(q * p.price)}</b>
      </div>
    );
  });
}

/* "Can't make it to pickup? Request delivery" box on an open order. */
function DeliveryBox({ o }) {
  const { UI, setUI, dtog, dsend, dacc, dkeep, FARM_PHONE, i18n: { t } } = useApp();
  const [err, setErr] = useState('');
  if (!canReq(o) && !(o.dreq && o.dreq.state === 'no')) return null;
  const d = o.dreq, st = d && d.state, open = UI.dro === o.id;

  if (st === 'farmer' || st === 'courier') {
    return (
      <div className="dstat">
        <b>{t(st === 'farmer' ? 'dr_farmer' : 'dr_courier')}</b>{t('dr_when', { w: d.window, a: d.addr })}
        {st === 'courier' ? <><br />{d.payer === 'customer' ? t('dr_fee_c', { f: money(d.fee) }) : t('dr_fee_f')}</> : null}
        {d.note ? <><br />{t('from_farm')} {d.note}</> : null}
      </div>
    );
  }
  if (st === 'offer') {
    return (
      <div className="dstat w">
        <b>{t('dr_offer', { f: money(d.fee) })}</b>{t('dr_when', { w: d.window, a: d.addr })}<br />{t('dr_offer_p')}
        {d.note ? <><br />{t('from_farm')} {d.note}</> : null}
        <div className="btns">
          <button type="button" className="solid" onClick={() => dacc(o.id)}>{t('dr_accept', { f: money(d.fee) })}</button>
          <button type="button" className="ghost" onClick={() => dkeep(o.id)}>{t('dr_keep')}</button>
        </div>
      </div>
    );
  }
  const on = st === 'requested' || open;
  let inner = null;
  if (st === 'requested') {
    inner = <div className="dstat w"><b>{t('dr_wait')}</b>{d.addr}{d.reason ? ' · ' + t('dr_r_' + d.reason) : ''}<br />{t('dr_wait_p')}</div>;
  } else if (open) {
    inner = (
      <>
        <label htmlFor={'dA-' + o.id}>{t('dr_addr')}</label>
        <input id={'dA-' + o.id} autoComplete="street-address" autoFocus placeholder={t('dr_addr_ph')} value={UI.dra} onChange={e => setUI({ dra: e.target.value })} />
        <label>{t('dr_why')}</label>
        <div className="rs">
          {['car', 'sick', 'sched', 'other'].map(r => (
            <button type="button" key={r} className="chip" aria-pressed={UI.drr === r} onClick={() => setUI({ drr: r })}>{t('dr_r_' + r)}</button>
          ))}
        </div>
        <label htmlFor={'dN-' + o.id}>{t('dr_note')}</label>
        <textarea id={'dN-' + o.id} placeholder={t('dr_note_ph')} value={UI.drn} onChange={e => setUI({ drn: e.target.value })} />
        <p className="err" id="dErr" hidden={!err}>{err}</p>
        <button type="button" className="big" onClick={async () => setErr((await dsend(o.id)) || '')}>{t('dr_send')}</button>
      </>
    );
  }
  return (
    <>
      {st === 'no' ? <div className="dstat x"><b>{t('dr_no')}</b>{d.note ? <>{d.note}<br /></> : null}{t('dr_no_p', { p: FARM_PHONE })}</div> : null}
      {canReq(o) ? (
        <div className="dbox">
          <label className="tog">
            <span>{t('dr_sw')}<small>{t('dr_sw_s')}</small></span>
            <input type="checkbox" checked={!!on} aria-label={t('dr_sw')} onChange={e => dtog(o.id, e.target.checked)} />
          </label>
          {inner}
        </div>
      ) : null}
    </>
  );
}

function OrderCard({ o }) {
  const { S, modify, askCancel, reorder, FARM_PHONE, i18n } = useApp();
  const { t, nice, mT, mReady, mDone } = i18n;
  const ed = S.editing === o.id;
  return (
    <article className="panel ord">
      <div className="ohead"><h3>#{o.id}</h3><b>{money(totalOf(S, o))}</b></div>
      {o.status === 'declined' ? <span className="pill bad">{t('couldnt')}</span>
        : o.status === 'cancelled' ? <span className="pill bad">{t('cancelled')}</span>
          : (
            <div className="track">
              {[t('received'), t('confirmed'), mReady(o.method), mDone(o.method)].map((s, i) => <div key={i} className={i <= STEP[o.status] ? 'on' : ''}>{s}</div>)}
            </div>
          )}
      {o.status === 'adjusted' ? <span className="pill warn">{t('changed')}</span> : null}
      <div className="meta">
        <span>{arranged(o) ? (o.dreq.state === 'farmer' ? t('dr_farmer') : t('dr_courier')) : mT(o.method)}</span>
        <span>{nice(o.date)}, {oTime(o, i18n)}</span>
        <span>{t(arranged(o) && o.pay === 'cash' ? 'cash_d' : o.pay)}{o.paid ? ' · ' + t('paid') : ''}</span>
      </div>
      <ItemLines o={o} showOrig />
      {o.fnote || o.fsub ? <div className="fnote"><b>{t('from_farm')}</b> {o.fnote || ''}{o.fsub ? ' ' + t('sub_off', { x: o.fsub }) : ''}</div> : null}
      {o.notes ? <p className="desc" style={{ marginTop: 10 }}>{t('your_instr', { x: o.notes })}</p> : null}
      <DeliveryBox o={o} />
      <div className="btns">
        {o.status === 'pending' ? (
          <>
            <button type="button" className="ghost" onClick={() => modify(o.id)}>{ed ? t('editing_btn') : t('modify')}</button>
            <button type="button" className="ghost danger" onClick={() => askCancel(o.id)}>{t('cancel_ord')}</button>
          </>
        ) : OPEN.includes(o.status)
          ? <span className="desc">{t('locked', { p: FARM_PHONE })}</span>
          : <button type="button" className="ghost" onClick={() => reorder(o.id)}>{t('again')}</button>}
      </div>
    </article>
  );
}

export default function MyOrders() {
  const { S, go, i18n: { t } } = useApp();
  const open = S.orders.filter(o => OPEN.includes(o.status)), past = S.orders.filter(o => !OPEN.includes(o.status));
  return (
    <section className="view" id="v-open">
      <h2 className="h2">{t('my_orders')}</h2>
      {open.length ? open.map(o => <OrderCard key={o.id} o={o} />) : (
        <div className="panel empty"><p>{t('no_open')}</p><button type="button" className="add" style={{ maxWidth: 260 }} onClick={() => go('browse')}>{t('browse_btn')}</button></div>
      )}
      {past.length ? <details open><summary>{t('past', { n: past.length })}</summary>{past.map(o => <OrderCard key={o.id} o={o} />)}</details> : null}
    </section>
  );
}
