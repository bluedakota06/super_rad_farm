/* Starting data for a first visit: sample products, two open orders, one past order, two subscribers. */
import { msg } from '../shared/rules';
import { sampleProducts } from '../shared/products';
import { nextDow, plus } from '../shared/util';

export function seed() {
  const u = plus(6);
  const items = sampleProducts(u);
  const S = { v: 3, role: 'customer', tab: 'browse', ftab: 'forders', items, cart: { scallion: 1, honey: 1 }, miss: {}, orders: [], msgs: [], subs: ['jamie.ortiz@example.com', 'lee.family@example.com'], myEmail: '', next: 1041, cat: 'All', q: '', fcat: 'pending', hcat: 'All', editing: null, prefs: { lang: 'en', cats: {} }, form: { name: 'Dana Lee', phone: '(651) 555-0187', method: 'market', pay: 'cash', notes: '' } };
  const o1 = { id: S.next++, items: { eggs: 1, carrot: 2, beef: 2 }, orig: { eggs: 1, carrot: 2, beef: 2 }, method: 'market', pay: 'cash', notes: 'Will bring my own bag.', name: 'Dana Lee', phone: '(651) 555-0187', status: 'confirmed', paid: false, date: nextDow(6), placed: Date.now() - 864e5 };
  const o2 = { id: S.next++, items: { radish: 2, spinach: 1, cilantro: 1 }, orig: { radish: 2, spinach: 1, cilantro: 1 }, method: 'door', pay: 'card', notes: 'Side door, please.', name: 'Marcus Johnson', phone: '(651) 555-0163', status: 'pending', paid: false, date: nextDow(3), placed: Date.now() - 3 * 36e5 };
  const o0 = { id: 1038, items: { chives: 2, kale: 1, honey: 1 }, orig: { chives: 2, kale: 1, honey: 1 }, method: 'market', pay: 'cash', notes: '', name: 'Dana Lee', phone: '(651) 555-0187', status: 'done', paid: true, date: plus(-2), placed: Date.now() - 6 * 864e5 };
  S.orders = [o2, o1, o0];
  const m1 = msg(S, o1, 'placed'); m1.at = Date.now() - 864e5;
  const m2 = msg(S, o1, 'farm_ok'); m2.at = Date.now() - 8e7;
  S.msgs = [m2, m1];
  return S;
}

/* A new visitor's own settings when the data lives on the server (cart, form, language, where they are in the app). */
export function blankState() {
  return {
    v: 3, role: 'customer', tab: 'browse', ftab: 'forders', items: [], cart: {}, miss: {}, orders: [], msgs: [], subs: [], myEmail: '', next: 0,
    cat: 'All', q: '', fcat: 'pending', hcat: 'All', editing: null, prefs: { lang: 'en', cats: {} },
    form: { name: '', phone: '', method: 'market', pay: 'cash', notes: '' },
  };
}
