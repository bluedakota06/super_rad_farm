/* App state and every action the screens can take.

   Two modes, chosen once at start-up (see src/index.js):
     demo   everything lives in this browser (localStorage "superrad3"). Actions run through src/shared/core.js here.
     cloud  products, orders, messages and the mailing list live on AWS. Actions are sent to the server, which runs the
            same src/shared/core.js, and the screens are refreshed from the server afterwards. Only the visitor's own
            settings (cart, form, language, current screen) stay in the browser ("superrad3-cloud").

   `S` has the same shape in both modes, so the screens do not care which one they are in.
   Each local change runs on a copy of the state, then React gets the new copy. */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { blankState, seed } from '../data/seed';
import { FARM_PHONE } from '../data/words';
import { makeI18n } from '../lib/i18n';
import { BY, capFor, catOn, needsReply, visible } from '../lib/logic';
import { ApiError, applyAction } from '../shared/core';
import { count } from '../lib/util';

const KEY_DEMO = 'superrad3';
const KEY_CLOUD = 'superrad3-cloud';
const SERVER_KEYS = ['items', 'orders', 'msgs', 'subs', 'next'];
const POLL_MS = 30000;
const clone = v => JSON.parse(JSON.stringify(v));
const DEMO = { mode: 'demo' };

function load(cloud) {
  let S = null;
  try { S = JSON.parse(localStorage.getItem(cloud ? KEY_CLOUD : KEY_DEMO)); } catch (e) { /* start fresh */ }
  if (!S || S.v !== 3) S = cloud ? blankState() : seed();
  if (cloud) Object.assign(S, { items: [], orders: [], msgs: [], subs: [], next: 0 });
  return S;
}

/* Short-lived screen state: which panel is open, text typed into a panel that is not saved yet. */
const initialUI = { dro: null, dra: '', drr: '', drn: '', dmode: null, adj: null, aq: {}, dec: null, edit: null, fq: '', pend: null };

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children, backend }) {
  const be = backend || DEMO;
  const cloud = be.mode === 'cloud';
  const [S, setS] = useState(() => load(cloud));
  const SRef = useRef(S);
  const [UI, setUIState] = useState(initialUI);
  const [toastState, setToastState] = useState({ msg: '', on: false });
  const [status, setStatus] = useState(cloud ? 'loading' : 'ready'); // loading | ready | error (cloud only)
  const [busy, setBusy] = useState(0);
  const timer = useRef();
  const lastServer = useRef('');

  const LANG = S.prefs.lang || 'en';
  const i18n = useMemo(() => makeI18n(LANG), [LANG]);
  const { t, nameL } = i18n;

  const setUI = useCallback(patch => setUIState(u => ({ ...u, ...(typeof patch === 'function' ? patch(u) : patch) })), []);
  const toast = useCallback(s => {
    clearTimeout(timer.current);
    setToastState({ msg: s, on: true });
    timer.current = setTimeout(() => setToastState(x => ({ ...x, on: false })), 2400);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  /* Runs `fn` on a copy of the latest state, keeps the copy and returns whatever `fn` returns.
     If `fn` throws, nothing is kept. */
  const update = useCallback(fn => {
    const next = clone(SRef.current);
    const result = fn(next);
    SRef.current = next;
    setS(next);
    return result;
  }, []);

  /* Save. In cloud mode only the visitor's own settings are saved here. */
  useEffect(() => {
    const toSave = cloud ? Object.fromEntries(Object.entries(S).filter(([k]) => !SERVER_KEYS.includes(k))) : S;
    try { localStorage.setItem(cloud ? KEY_CLOUD : KEY_DEMO, JSON.stringify(toSave)); } catch (e) {
      if (e && /quota/i.test(e.name + ' ' + e.message)) toast('Browser storage is full. Try smaller photos.');
    }
  }, [S, cloud, toast]);

  useEffect(() => { document.documentElement.lang = S.role === 'customer' && LANG === 'zh' ? 'zh-CN' : 'en'; }, [S.role, LANG]);

  const cur = () => SRef.current;
  const orderIn = (d, id) => d.orders.find(x => x.id === +id);

  /* ---------- cloud: read what the server has ---------- */
  const scopeNow = () => (SRef.current.role === 'farmer' ? 'farmer' : 'customer');
  const refresh = useCallback(async () => {
    if (!cloud) return;
    const scope = scopeNow();
    try {
      const data = await be.sync(scope);
      if (scope !== scopeNow()) return;      // the person switched view while we were waiting
      setStatus('ready');
      if (!data) return;                     // farmer screens before sign-in
      const snap = JSON.stringify(data);
      if (snap === lastServer.current) return;
      lastServer.current = snap;
      const next = { ...SRef.current, items: data.items, orders: data.orders, msgs: data.msgs, subs: data.subs };
      SRef.current = next;
      setS(next);
    } catch (e) {
      console.error(e);
      setStatus(s => (s === 'ready' ? s : 'error'));
    }
  }, [be, cloud]);

  useEffect(() => {
    if (!cloud) return undefined;
    refresh();
    const id = setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(id); window.removeEventListener('focus', onFocus); };
  }, [cloud, refresh, S.role]);

  /* ---------- running an action ---------- */
  const run = async (action, payload) => {
    if (cloud) return be.act(action, payload);
    try {
      const result = update(d => applyAction(d, { open: true }, action, payload, { allowDataUrls: true }));
      return { ok: true, result };
    } catch (e) {
      if (e instanceof ApiError) return { ok: false, code: e.code, detail: e.detail };
      throw e;
    }
  };
  /* Always resolves to { ok, ... }. In cloud mode the screens are refreshed afterwards, whether it worked or not. */
  const act = async (action, payload) => {
    setBusy(n => n + 1);
    try {
      const r = await run(action, payload);
      if (cloud) await refresh();
      return r;
    } catch (e) {
      console.error(e);
      return { ok: false, code: 'net' };
    } finally {
      setBusy(n => n - 1);
    }
  };
  const failMsg = r => {
    const S0 = cur();
    switch (r.code) {
      case 'stock': return t('only_left', { x: (r.detail || []).map(d => d.cap + ' ' + nameL(BY(S0, d.id) || { name: d.id })).join(', ') });
      case 'locked': case 'not_found': return t('err_locked');
      case 'forbidden': return t('err_forbidden');
      case 'net': return t('err_net');
      default: return t('err_generic');
    }
  };
  /* Runs an action; on success calls onOk(result), on failure shows the reason. */
  const doAct = async (action, payload, onOk) => {
    const r = await act(action, payload);
    if (r.ok) { if (onOk) await onOk(r.result); } else toast(failMsg(r));
    return r;
  };

  /* ---------- navigation ---------- */
  const go = x => {
    update(d => {
      if (['forders', 'harvest', 'post'].includes(x)) { d.role = 'farmer'; d.ftab = x; } else { d.role = 'customer'; d.tab = x; }
    });
    window.scrollTo(0, 0);
  };
  const setRole = role => { update(d => { d.role = role; }); setUI({ adj: null, dec: null, edit: null }); window.scrollTo(0, 0); };

  /* ---------- customer: browse, cart, preferences ---------- */
  const setCat = c => update(d => { d.cat = c; });
  const setQ = q => update(d => { d.q = q; });
  const setLang = l => { update(d => { d.prefs.lang = l; }); toast(makeI18n(l).t('pr_saved')); };
  const toggleCat = (c, on) => { update(d => { d.prefs.cats[c] = on; }); toast(t('pr_saved')); };
  const setForm = patch => update(d => { Object.assign(d.form, patch); });

  const step = (id, delta) => {
    const S0 = cur();
    const cap = capFor(S0, id);
    const nq = Math.min(cap, Math.max(0, (S0.cart[id] || 0) + delta));
    update(d => { if (nq) d.cart[id] = nq; else delete d.cart[id]; });
    if (delta > 0 && nq === 1 && S0.tab === 'browse') toast(t('added', { x: nameL(BY(S0, id)) }));
  };
  const rmmiss = id => update(d => { delete d.miss[id]; });

  /* Returns an error message to show under the sign-up box, or null. */
  const joinList = async v => {
    const r = await act('subscribe', { email: v });
    if (!r.ok) return failMsg(r);
    update(d => { d.myEmail = v; });
    return null;
  };
  const unsub = async () => {
    await act('unsubscribe', { email: cur().myEmail });
    update(d => { d.myEmail = ''; });
  };

  /* Returns an error message to show under the form, or null once the order is placed or saved. */
  const placeOrder = async () => {
    const S0 = cur(), f = S0.form;
    const items = Object.fromEntries(Object.entries(S0.cart).filter(([k, q]) => q > 0 && BY(S0, k)));
    const missing = [!f.name.trim() && t('need_name'), f.phone.replace(/\D/g, '').length < 10 && t('need_phone')].filter(Boolean);
    if (missing.length) return t('need', { x: missing.join(t('and')) });
    if (!S0.editing && !count(items)) return t('need_items');
    const over = Object.entries(items).filter(([k, q]) => q > capFor(S0, k));
    if (over.length) return t('only_left', { x: over.map(([k]) => capFor(S0, k) + ' ' + nameL(BY(S0, k))).join(', ') });
    const editingId = S0.editing;
    const r = await act('placeOrder', {
      items, editingId, form: { name: f.name, phone: f.phone, method: f.method, pay: f.pay, notes: f.notes },
    });
    if (!r.ok) return failMsg(r);
    const id = r.result.orderId;
    update(d => { d.miss = {}; d.editing = null; d.cart = {}; if (!editingId) d.form.notes = ''; });
    if (r.result.cancelled) { go('open'); toast(t('cancelled_t', { n: id })); } else {
      go('pickup');
      toast(editingId ? t('updated_t', { n: id }) : t('sent', { n: id }));
    }
    return null;
  };

  /* ---------- customer: my orders ---------- */
  const cancelOrder = id => doAct('cancelOrder', { orderId: id }, () => {
    update(d => { if (d.editing === id) { d.editing = null; d.cart = {}; } });
    toast(t('cancelled_t', { n: id }));
  });
  const askCancel = id => setUI({ pend: id });
  const closeDialog = () => setUI({ pend: null });
  const confirmCancel = () => { const id = UI.pend; setUI({ pend: null }); if (id != null) return cancelOrder(id); return null; };

  const modify = oid => {
    const o = orderIn(cur(), oid);
    update(d => {
      d.editing = o.id; d.miss = {}; d.cart = Object.assign({}, o.items);
      Object.assign(d.form, { name: o.name, phone: o.phone, method: o.method, pay: o.pay, notes: o.notes });
    });
    go('order');
  };
  const discard = () => { update(d => { d.editing = null; d.cart = {}; }); go('open'); toast(t('discarded')); };
  const reorder = oid => {
    const { added, missN } = update(d => {
      let added = 0, missN = 0;
      d.miss = d.miss || {};
      const o = orderIn(d, oid), src = o.orig || o.items;
      for (const k of Object.keys(src)) {
        const p = BY(d, k), want = src[k];
        const avail = p && visible(p) && catOn(d, p.cat) ? Math.max(0, capFor(d, k) - (d.cart[k] || 0)) : 0;
        const q = Math.min(avail, want);
        if (q > 0) { d.cart[k] = (d.cart[k] || 0) + q; added++; }
        if (q < want) { d.miss[k] = { want }; missN++; }
      }
      return { added, missN };
    });
    go('order');
    toast(t('reordered', { n: added }) + (missN ? ' · ' + t('reorder_miss', { n: missN }) : ''));
  };

  /* delivery request (customer side) */
  const dtog = async (oid, on) => {
    const o = orderIn(cur(), oid), d = o.dreq;
    if (d && d.state === 'requested' && !on) {
      await doAct('withdrawDelivery', { orderId: oid }, () => toast(t('dr_withdrawn')));
      return;
    }
    setUI(u => (on ? { dro: oid, dra: u.dra || cur().form.addr || '', drr: u.drr || '' } : { dro: null }));
  };
  /* Returns an error message to show in the box, or null. */
  const dsend = async oid => {
    if (!UI.dra.trim()) return t('dr_need');
    const r = await act('requestDelivery', { orderId: oid, addr: UI.dra, reason: UI.drr, cnote: UI.drn });
    if (!r.ok) return failMsg(r);
    update(s => { s.form.addr = UI.dra.trim(); });
    setUI({ dro: null, drn: '', drr: '' });
    toast(t('dr_sent'));
    return null;
  };
  const dacc = oid => doAct('acceptCourier', { orderId: oid }, () => toast(t('dr_accepted')));
  const dkeep = oid => doAct('keepPickup', { orderId: oid });

  /* ---------- farmer: orders ---------- */
  const fcat = k => { update(d => { d.fcat = k; }); setUI({ fq: '', adj: null, dec: null }); };
  const copysubs = () => {
    const txt = cur().subs.join(', ');
    try {
      navigator.clipboard.writeText(txt).then(() => toast('Emails copied'), () => toast('Copy blocked. Select the emails instead.'));
    } catch (er) { toast('Copy blocked. Select the emails instead.'); }
  };
  const fok = oid => doAct('confirmOrder', { orderId: oid }, () => toast(`Order #${oid} confirmed · customer notified`));
  const adjOpen = o => setUI({ adj: o.id, dec: null, aq: Object.assign({}, o.items) });
  const adjStep = (o, id, delta) => setUI(u => ({ aq: { ...u.aq, [id]: Math.max(0, Math.min(o.items[id], u.aq[id] + delta)) } }));
  const adjsave = (oid, note, sb) => doAct('adjustOrder', { orderId: oid, quantities: UI.aq, note, sub: sb }, () => {
    setUI({ adj: null });
    toast(`Order #${oid} confirmed with changes · customer notified`);
  });
  const decOpen = oid => setUI({ dec: oid, adj: null });
  const decsave = (oid, note) => doAct('declineOrder', { orderId: oid, note }, () => {
    setUI({ dec: null });
    toast(`Customer told order #${oid} can't be filled`);
  });
  const closeAct = () => setUI({ adj: null, dec: null });
  const fready = oid => doAct('markReady', { orderId: oid }, res => toast(`Order #${oid} marked ${res.method === 'door' ? 'out for delivery' : 'ready for pickup'}`));
  const fdone = oid => doAct('markDone', { orderId: oid }, res => toast(`Order #${oid} ${res.method === 'door' ? 'delivered' : 'picked up'}`));
  const fpaid = oid => doAct('togglePaid', { orderId: oid });

  /* delivery request (farmer side) */
  const dfm = (oid, m) => setUI({ dmode: { id: oid, m } });
  const dfclose = () => setUI({ dmode: null });
  const dfsave = (oid, v) => doAct('replyDelivery', { orderId: oid, mode: UI.dmode.m, win: v.win, fee: v.fee, payer: v.payer, note: v.note }, res => {
    setUI({ dmode: null });
    toast(`Reply sent to ${res.name} · order #${oid}`);
  });

  /* ---------- farmer: harvest ---------- */
  /* Photos picked in this browser arrive as data: URLs. In cloud mode they are uploaded to S3 and replaced by their path. */
  const uploadAll = photos => Promise.all(photos.map(src => (/^data:/.test(src) && be.uploadPhoto ? be.uploadPhoto(src) : src)));

  const hcat = c => { update(d => { d.hcat = c; }); setUI({ edit: null }); };
  const hstep = (id, delta) => doAct('stepStock', { id, delta });
  const hpause = id => {
    const name = BY(cur(), id).name;
    return doAct('togglePause', { id }, res => toast(`${name} ${res.paused ? 'paused, hidden from customers' : 'back on sale'}`));
  };
  const hextend = id => doAct('extendProduct', { id });
  const hedit = id => setUI({ edit: id });
  const ecancel = () => setUI({ edit: null });
  const esave = async (id, v) => {
    const name = BY(cur(), id).name;
    let img;
    try { img = await uploadAll(v.photos); } catch (e) { console.error(e); toast(t('err_net')); return; }
    await doAct('saveProduct', { id, desc: v.desc, note: v.note, img }, () => {
      setUI({ edit: null });
      toast(`${name} saved · customers see it now`);
    });
  };
  /* Called when the farmer finishes typing in "Left to sell" or "Price". */
  const hfield = (id, field, raw) => {
    const p = BY(cur(), id);
    if (!p) return Promise.resolve();
    return doAct(field === 'left' ? 'setStock' : 'setPrice', { id, [field]: raw }, () => toast(`${p.name} updated`));
  };
  /* Returns an error message to show under the form, or null once it is posted. */
  const addProduct = async v => {
    let img;
    try { img = await uploadAll(v.photos); } catch (e) { console.error(e); return t('err_net'); }
    const r = await act('addProduct', { name: v.name, cat: v.cat, price: v.price, unit: v.unit, left: v.left, until: v.until, desc: v.desc, note: v.note, img });
    if (!r.ok) return failMsg(r);
    go('harvest');
    toast(`${r.result.name} is now for sale`);
    return null;
  };
  const loadSample = () => doAct('loadSample', {}, res => toast(`Added ${res.added} sample products`));

  const value = {
    S, UI, setUI, i18n, toast, toastState, FARM_PHONE, cloud, status, busy, refresh,
    FarmerGate: be.FarmerGate, resolveUrl: be.resolveUrl,
    go, setRole, setCat, setQ, setLang, toggleCat, setForm, step, rmmiss, joinList, unsub, placeOrder,
    cancelOrder, askCancel, closeDialog, confirmCancel, modify, discard, reorder, dtog, dsend, dacc, dkeep,
    fcat, copysubs, fok, adjOpen, adjStep, adjsave, decOpen, decsave, closeAct, fready, fdone, fpaid, dfm, dfclose, dfsave,
    hcat, hstep, hpause, hextend, hedit, ecancel, esave, hfield, addProduct, loadSample,
    badge: count(S.cart), fbadge: S.orders.filter(needsReply).length,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
