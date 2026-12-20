import React, { useState } from 'react';
import Pic from '../components/Pic';
import { useApp } from '../context/AppContext';
import { EN } from '../data/words';
import { BY, FGROUP, STEP, arranged, totalOf } from '../lib/logic';
import { money, parse } from '../lib/util';

/* Order lines for the farmer (always in English, shows what the customer first ordered). */
function FItemLines({ o }) {
  const { S } = useApp();
  return Object.keys(Object.assign({}, o.orig, o.items)).map(k => {
    const p = BY(S, k), q = o.items[k] || 0, oq = (o.orig || {})[k] || 0;
    if (!p) return null;
    return (
      <div className="line" key={k}>
        <Pic p={p} />
        <span className="nm">{p.name}<small>{q} × {money(p.price)}{oq !== q ? <>{' '}<s>ordered {oq}</s></> : null}</small></span>
        <b>{money(q * p.price)}</b>
      </div>
    );
  });
}

function FDstat({ o }) {
  const d = o.dreq;
  const m = {
    farmer: ['You offered to drop it off', ''],
    courier: ['Courier delivery ' + (d.payer === 'customer' ? '· customer pays ' + money(d.fee) : '· farm covers ' + money(d.fee)), ''],
    offer: ['Courier offer sent · waiting for customer to accept ' + money(d.fee), 'w'],
    no: ["You said you can't deliver · pickup unchanged", 'x'],
    withdrawn: ['Customer withdrew delivery request · pickup unchanged', ''],
  }[d.state];
  if (!m) return null;
  return (
    <div className={'dstat ' + m[1]}>
      <b>{m[0]}</b>{d.window ? d.window + ' · ' : ''}{d.addr || ''}
      {d.state === 'courier' ? <><br />Book the courier from your DoorDash account and share the tracking link with the customer. This demo doesn't call DoorDash.</> : null}
    </div>
  );
}

/* Reply form for one of the three answers (drop it off, send a courier, can't deliver). Starts fresh for each answer. */
function ReplyForm({ o, m }) {
  const { dfsave, dfclose } = useApp();
  const c = m === 'courier', n = m === 'no';
  const [win, setWin] = useState(c ? '1–3pm' : 'After market, 1:30–2:30pm');
  const [fee, setFee] = useState('8.50');
  const [payer, setPayer] = useState('customer');
  const [note, setNote] = useState('');
  return (
    <div className="adj">
      {n ? (
        <>
          <b>Can't deliver</b>
          <label htmlFor="dfN">Note to customer</label>
          <input id="dfN" value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Sorry, I'm at the market alone today. I'll hold it for next Saturday." />
        </>
      ) : (
        <>
          <b>{c ? 'Send a courier (DoorDash)' : "I'll drop it off"}</b>
          <label htmlFor="dfW">When</label><input id="dfW" value={win} onChange={e => setWin(e.target.value)} />
          {c ? (
            <>
              <label htmlFor="dfF">Courier fee ($)</label>
              <input id="dfF" type="number" min="0" step="0.5" inputMode="decimal" value={fee} onChange={e => setFee(e.target.value)} />
              <label>Who pays the fee?</label>
              <div className="opts">
                <label className={'opt' + (payer === 'customer' ? ' on' : '')}><input type="radio" name="dfP" value="customer" checked={payer === 'customer'} onChange={() => setPayer('customer')} /><span><b>Customer pays</b><small>They accept the fee in the app first</small></span></label>
                <label className={'opt' + (payer === 'farm' ? ' on' : '')}><input type="radio" name="dfP" value="farm" checked={payer === 'farm'} onChange={() => setPayer('farm')} /><span><b>Farm covers it</b><small>Booked right away, no charge to the customer</small></span></label>
              </div>
            </>
          ) : null}
          <label htmlFor="dfN">Note to customer (optional)</label>
          <input id="dfN" value={note} onChange={e => setNote(e.target.value)} placeholder={c ? 'e.g. Courier will text you when close' : 'e.g. On my way home anyway!'} />
        </>
      )}
      <div className="btns">
        <button type="button" className={'solid' + (n ? ' danger' : '')} onClick={() => dfsave(o.id, { note, win, fee, payer })}>{n ? 'Tell the customer' : c ? 'Send to customer' : 'Confirm drop-off'}</button>
        <button type="button" className="ghost" onClick={dfclose}>Back</button>
      </div>
    </div>
  );
}

/* The customer asked for delivery: the farmer picks one of three answers. */
function FDreq({ o }) {
  const { UI, dfm } = useApp();
  const d = o.dreq, R = { car: 'Car trouble', sick: 'Feeling sick', sched: 'Schedule change', other: 'Something else' };
  const open = UI.dmode && UI.dmode.id === o.id;
  return (
    <div className="dreq">
      <h4>{o.name} can't make it to {EN('m_' + o.method).replace(/^Pickup at /, '')}. Delivery requested.</h4>
      <div>{d.reason ? R[d.reason] + ' · ' : ''}<b>{d.addr}</b>{d.cnote ? <><br />“{d.cnote}”</> : null}</div>
      {open ? <ReplyForm key={UI.dmode.m} o={o} m={UI.dmode.m} /> : (
        <div className="btns">
          <button type="button" className="solid" onClick={() => dfm(o.id, 'farmer')}>I'll drop it off</button>
          <button type="button" className="ghost" onClick={() => dfm(o.id, 'courier')}>Send a courier</button>
          <button type="button" className="ghost danger" onClick={() => dfm(o.id, 'no')}>Can't deliver</button>
        </div>
      )}
    </div>
  );
}

/* "Short or change": lower the quantities the farm can send. */
function AdjustPanel({ o }) {
  const { S, UI, adjStep, adjsave, closeAct } = useApp();
  const [note, setNote] = useState('');
  const [sb, setSb] = useState('');
  return (
    <div className="adj">
      <b>Short or change</b>
      <p className="desc">Lower what you can send. Stock you don't send goes back on sale.</p>
      {Object.entries(o.items).map(([k, q]) => {
        const p = BY(S, k);
        return (
          <div className="line" key={k}>
            <Pic p={p} />
            <span className="nm">{(p || {}).name || k}<small>ordered {(o.orig || {})[k] != null ? o.orig[k] : q}</small></span>
            <div className="step">
              <button type="button" aria-label="Less" onClick={() => adjStep(o, k, -1)}>−</button>
              <span>{UI.aq[k]}</span>
              <button type="button" aria-label="More" disabled={UI.aq[k] >= q} onClick={() => adjStep(o, k, 1)}>+</button>
            </div>
          </div>
        );
      })}
      <label htmlFor="aNote">Note to customer</label>
      <input id="aNote" placeholder="e.g. Frost got some of the spinach" value={note} onChange={e => setNote(e.target.value)} />
      <label htmlFor="aSub">Suggest a substitute (optional)</label>
      <input id="aSub" placeholder="e.g. 1 bunch kale" value={sb} onChange={e => setSb(e.target.value)} />
      <div className="btns">
        <button type="button" className="solid" onClick={() => adjsave(o.id, note.trim(), sb.trim())}>Confirm with changes</button>
        <button type="button" className="ghost" onClick={closeAct}>Cancel</button>
      </div>
    </div>
  );
}

function DeclinePanel({ o }) {
  const { decsave, closeAct } = useApp();
  const [note, setNote] = useState('');
  return (
    <div className="adj">
      <b>Can't fill this order</b>
      <label htmlFor="dNote">Note to customer</label>
      <input id="dNote" placeholder="e.g. Sorry, we sold out at the market" value={note} onChange={e => setNote(e.target.value)} />
      <div className="btns">
        <button type="button" className="ghost danger" onClick={() => decsave(o.id, note.trim())}>Tell the customer</button>
        <button type="button" className="ghost" onClick={closeAct}>Back</button>
      </div>
    </div>
  );
}

function FCard({ o }) {
  const { S, UI, fok, adjOpen, decOpen, fready, fdone, fpaid } = useApp();
  const r = o.method === 'door' ? EN('r_door') : EN('r_pick'), dn = o.method === 'door' ? EN('d_door') : EN('d_pick');
  const dq = o.dreq && o.dreq.state === 'requested';
  const st = {
    pending: ['Needs reply', 'warn'], confirmed: ['Confirmed', ''], adjusted: ['Confirmed with changes', ''],
    ready: [r, ''], done: [dn, ''], declined: ["Couldn't fill", 'bad'], cancelled: ['Cancelled by customer', 'bad'],
  }[o.status];

  let acts;
  if (UI.adj === o.id) acts = <AdjustPanel o={o} />;
  else if (UI.dec === o.id) acts = <DeclinePanel o={o} />;
  else {
    const b = {
      pending: (
        <>
          <button type="button" className="solid" onClick={() => fok(o.id)}>Mark confirmed</button>
          <button type="button" className="ghost" onClick={() => adjOpen(o)}>Short or change</button>
          <button type="button" className="ghost danger" onClick={() => decOpen(o.id)}>Can't fill</button>
        </>
      ),
      confirmed: <button type="button" className="solid" onClick={() => fready(o.id)}>Mark {r.toLowerCase()}</button>,
      ready: <button type="button" className="solid" onClick={() => fdone(o.id)}>Confirm {dn.toLowerCase()}</button>,
    }[o.status === 'adjusted' ? 'confirmed' : o.status] || null;
    const pay = ['confirmed', 'adjusted', 'ready', 'done'].includes(o.status)
      ? <button type="button" className="ghost" aria-pressed={o.paid} onClick={() => fpaid(o.id)}>{o.paid ? 'Paid ✓ (undo)' : 'Payment received'}</button> : null;
    acts = <div className="btns">{b}{pay}</div>;
  }
  if (dq) acts = <><FDreq o={o} />{o.status === 'pending' ? acts : null}</>;

  return (
    <article className="panel ord">
      <div className="ohead">
        <h3>Order #{o.id}</h3>
        <span>{dq ? <><span className="pill warn">Delivery requested</span>{' '}</> : null}<span className={'pill ' + st[1]}>{st[0]}</span> <b>{money(totalOf(S, o))}</b></span>
      </div>
      {['declined', 'cancelled'].includes(o.status) ? null : (
        <div className="track">{['Placed', 'Confirmed', r, dn].map((s, i) => <div key={i} className={i <= STEP[o.status] ? 'on' : ''}>{s}</div>)}</div>
      )}
      <div className="meta cust">
        <span><b style={{ color: 'var(--ink)' }}>{o.name}</b></span>
        <a href={'tel:' + o.phone.replace(/[^\d+]/g, '')}>Call {o.phone}</a>
        <span>Placed {new Date(o.placed).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>
      </div>
      <div className="meta">
        <span>{arranged(o) ? (o.dreq.state === 'farmer' ? 'You drop off' : 'Courier delivery') + ' to ' + o.dreq.addr : EN('m_' + o.method)}</span>
        <span>{parse(o.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}, {arranged(o) && o.dreq.window ? o.dreq.window : EN('t_' + o.method)}</span>
        <span>{EN(arranged(o) && o.pay === 'cash' ? 'cash_d' : o.pay)} · {o.paid ? 'paid' : 'not paid yet'}</span>
      </div>
      {o.dreq && !dq ? <FDstat o={o} /> : null}
      <FItemLines o={o} />
      {o.notes ? <div className="fnote"><b>Customer note:</b> {o.notes}</div> : null}
      {o.fnote && UI.adj !== o.id ? <p className="desc" style={{ marginTop: 8 }}>Your note: {o.fnote}{o.fsub ? ` · Substitute: ${o.fsub}` : ''}</p> : null}
      {acts}
    </article>
  );
}

export default function FarmerOrders() {
  const { S, UI, setUI, fcat, copysubs } = useApp();
  const n = k => S.orders.filter(FGROUP[k]).length;
  const live = S.orders.filter(o => !['declined', 'cancelled'].includes(o.status));
  const week = live.reduce((s, o) => s + totalOf(S, o), 0);
  const unpaid = live.filter(o => !o.paid && o.status !== 'pending').reduce((s, o) => s + totalOf(S, o), 0);

  const q = UI.fq.trim().toLowerCase(), d = q.replace(/\D/g, '');
  const list = q
    ? S.orders.filter(o => String(o.id).includes(q.replace(/^#/, '')) || (d.length >= 3 && o.phone.replace(/\D/g, '').includes(d)) || o.name.toLowerCase().includes(q))
    : S.orders.filter(FGROUP[S.fcat]);

  return (
    <section className="view" id="v-forders">
      <div className="kpis">
        <div className="kpi a"><b>{n('pending')}</b><span>Need your reply</span></div>
        <div className="kpi"><b>{n('confirmed') + n('ready')}</b><span>To pack and hand off</span></div>
        <div className="kpi"><b>{money(week)}</b><span>Total ordered</span></div>
        <div className="kpi" style={{ background: '#2f7a42' }}><b>{money(unpaid)}</b><span>Not paid yet</span></div>
      </div>
      <input className="search" id="fq" type="search" placeholder="Search by order number, phone or name" aria-label="Search orders" value={UI.fq} onChange={e => setUI({ fq: e.target.value })} />
      <div className="chips" role="toolbar" aria-label="Order status" id="fchips">
        {[['pending', 'Needs reply'], ['confirmed', 'Confirmed'], ['ready', 'Ready'], ['done', 'Done']].map(([k, s]) => (
          <button type="button" key={k} className="chip" aria-pressed={!q && S.fcat === k} onClick={() => fcat(k)}>{s}{k === 'pending' && n(k) ? <i>{n(k)}</i> : null}</button>
        ))}
      </div>
      <div id="fol">
        {q ? <p className="desc" style={{ margin: '0 0 10px' }}>{list.length} order{list.length === 1 ? '' : 's'} match “{UI.fq.trim()}” across all statuses</p> : null}
        {list.length ? list.map(o => <FCard key={o.id} o={o} />) : <div className="panel empty"><p>No orders here.</p></div>}
      </div>
      <details className="panel" style={{ marginTop: 20 }}>
        <summary>Mailing list · {S.subs.length} subscriber{S.subs.length === 1 ? '' : 's'}</summary>
        <div className="subs">{S.subs.length ? S.subs.map(e => <span key={e}>{e}</span>) : <span>No one yet</span>}</div>
        <div className="btns"><button type="button" className="ghost" onClick={copysubs}>Copy all emails</button></div>
        <p className="sample">Paste into your email tool to send the weekly list. This demo doesn't send email.</p>
      </details>
    </section>
  );
}
