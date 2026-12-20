/* The app in cloud mode: the screens talk to the real server logic (src/shared/api.js) through a fake network.
   Each "browser" has its own customer code, like real visitors. */
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import { createApi } from './shared/api';
import { createMemoryDb } from './shared/memoryDb';

const click = el => act(async () => { fireEvent.click(el); });
const change = (el, value) => act(async () => { fireEvent.change(el, { target: { value } }); });
const nav = name => click(screen.getByRole('button', { name }));
const settle = () => act(async () => {});
const toastText = () => document.getElementById('toast').textContent;

let db, api, calls;
const CUSTOMER_A = 'a'.repeat(64), CUSTOMER_B = 'b'.repeat(64);

/* A stand-in for src/api/cloudBackend.js that sends calls straight to the server logic. */
function makeBackend({ token, farmer = false, fail = false } = {}) {
  return {
    mode: 'cloud',
    FarmerGate: farmer ? ({ children }) => <>{children}</> : ({ children }) => <p>Please sign in</p>,
    async sync(scope) {
      calls.push('sync:' + scope);
      if (fail) throw new Error('offline');
      const r = await api.sync({ scope, token, isFarmer: farmer });
      if (!r.ok) { if (r.code === 'forbidden') return null; throw new Error(r.code); }
      return r.result;
    },
    async act(action, payload) {
      calls.push(action);
      if (fail) throw new Error('offline');
      return api.act({ action, payload: JSON.parse(JSON.stringify(payload)), token, isFarmer: farmer });
    },
    resolveUrl: async p => 'https://photos.example/' + p,
  };
}

beforeEach(async () => {
  localStorage.clear();
  jest.useFakeTimers();
  calls = [];
  db = createMemoryDb();
  api = createApi(db);
  await api.act({ action: 'loadSample', payload: {}, isFarmer: true });
});
afterEach(() => { act(() => { jest.runOnlyPendingTimers(); }); jest.useRealTimers(); });

const open = async opts => { render(<App backend={makeBackend(opts)} />); await settle(); };
const fillCheckout = async () => {
  await change(screen.getByLabelText('Name'), 'Dana Lee');
  await change(screen.getByLabelText('Phone number'), '(651) 555-0187');
};

test('shows a loading message, then the harvest from the server', async () => {
  render(<App backend={makeBackend({ token: CUSTOMER_A })} />);
  expect(screen.getByText("Loading this week's harvest…")).toBeInTheDocument();
  await settle();
  expect(screen.getByRole('heading', { name: 'Scallions' })).toBeInTheDocument();
  expect(screen.getAllByRole('article')).toHaveLength(12); // one sample product is paused
});

test('a customer places an order; it shows in My orders and the stock on the server drops', async () => {
  await open({ token: CUSTOMER_A });
  await click(within(screen.getByRole('heading', { name: 'Wildflower honey' }).closest('article')).getByRole('button', { name: 'Add to cart' }));
  await nav(/^Cart/);
  await fillCheckout();
  await click(screen.getByRole('button', { name: /Place order/ }));
  expect(toastText()).toBe('Order #1001 sent to the farm');
  expect(db.t.product.get('honey').left).toBe(14);
  expect(db.t.order.get(1001).status).toBe('pending');
  await nav('My orders');
  expect(screen.getByRole('heading', { name: '#1001' })).toBeInTheDocument();
  // the browser keeps only the visitor's own settings, not the server's data
  const local = JSON.parse(localStorage.getItem('superrad3-cloud'));
  expect(local.orders).toBeUndefined();
  expect(local.items).toBeUndefined();
  expect(local.cart).toEqual({});
});

test('another customer never sees that order', async () => {
  await api.act({ action: 'placeOrder', token: CUSTOMER_A, payload: { items: { honey: 1 }, form: { name: 'Dana', phone: '6515550187', method: 'market', pay: 'cash' } } });
  await open({ token: CUSTOMER_B });
  await nav('My orders');
  expect(screen.queryByRole('heading', { name: '#1001' })).not.toBeInTheDocument();
  expect(screen.getByText('No open orders right now.')).toBeInTheDocument();
});

test('the last jar: if someone else buys it first, the order is refused with a clear message', async () => {
  db.t.product.get('honey').left = 1;
  await open({ token: CUSTOMER_A });
  await click(within(screen.getByRole('heading', { name: 'Wildflower honey' }).closest('article')).getByRole('button', { name: 'Add to cart' }));
  await nav(/^Cart/);
  await fillCheckout();
  // another shopper buys it while this one is typing
  await api.act({ action: 'placeOrder', token: CUSTOMER_B, payload: { items: { honey: 1 }, form: { name: 'Sam', phone: '6515550111', method: 'market', pay: 'cash' } } });
  await click(screen.getByRole('button', { name: /Place order/ }));
  expect(screen.getByText(/Only .* left/)).toBeInTheDocument();
  expect(db.t.product.get('honey').left).toBe(0);
  expect([...db.t.order.values()].length).toBe(1);
});

test('the farmer sees every order and can work it through; the customer sees the update', async () => {
  await api.act({ action: 'placeOrder', token: CUSTOMER_A, payload: { items: { honey: 1 }, form: { name: 'Dana Lee', phone: '6515550187', method: 'market', pay: 'cash' } } });
  localStorage.clear();
  await open({ farmer: true, token: CUSTOMER_B });
  await nav('Farmer');
  expect(screen.getByRole('heading', { name: /Order #1001/ })).toBeInTheDocument();
  await click(screen.getByRole('button', { name: 'Mark confirmed' }));
  expect(toastText()).toBe('Order #1001 confirmed · customer notified');
  expect(db.t.order.get(1001).status).toBe('confirmed');
  // the farmer cannot be tricked into customer data: the farmer's own customer view shows only their own orders
  await nav('Customer');
  await nav('My orders');
  expect(screen.queryByRole('heading', { name: '#1001' })).not.toBeInTheDocument();
});

test('a customer cannot see the farmer screens without signing in', async () => {
  await open({ token: CUSTOMER_A });
  await nav('Farmer');
  expect(screen.getByText('Please sign in')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /Order #/ })).not.toBeInTheDocument();
});

test('farmer actions are refused by the server for a customer even if the screens were shown', async () => {
  await api.act({ action: 'placeOrder', token: CUSTOMER_A, payload: { items: { honey: 1 }, form: { name: 'Dana', phone: '6515550187', method: 'market', pay: 'cash' } } });
  const sneaky = makeBackend({ token: CUSTOMER_A, farmer: false });
  expect(await sneaky.act('confirmOrder', { orderId: 1001 })).toMatchObject({ ok: false, code: 'forbidden' });
  expect(await sneaky.act('setPrice', { id: 'honey', price: 0.01 })).toMatchObject({ ok: false, code: 'forbidden' });
  expect(db.t.order.get(1001).status).toBe('pending');
});

test('harvest changes made by the farmer reach customers', async () => {
  await open({ farmer: true, token: CUSTOMER_B });
  await nav('Farmer');
  await nav('My harvest');
  const input = document.getElementById('lq-kale');
  await change(input, '25');
  await act(async () => { fireEvent.blur(input); });
  expect(db.t.product.get('kale').left).toBe(25);
  expect(toastText()).toBe('Lacinato kale updated');
  await click(screen.getAllByRole('button', { name: 'Pause' })[0]);
  expect(db.t.product.get('scallion').paused).toBe(true);
  await nav('Post harvest');
  await change(document.getElementById('pName'), 'Purple turnips');
  await click(screen.getByRole('button', { name: 'Post to customers' }));
  expect(toastText()).toBe('Purple turnips is now for sale');
  expect([...db.t.product.values()].some(p => p.name === 'Purple turnips' && p.art)).toBe(true);
});

test('an empty farm: customers see a friendly message, the farmer can load sample products', async () => {
  db.t.product.clear();
  await open({ token: CUSTOMER_A });
  expect(screen.getByText(/hasn't posted this week's harvest yet/)).toBeInTheDocument();
  await nav('Farmer');
  expect(screen.getByText('Please sign in')).toBeInTheDocument();
});

test('farmer on an empty farm can load the sample products', async () => {
  db.t.product.clear();
  await open({ farmer: true, token: CUSTOMER_B });
  await nav('Farmer');
  await nav('My harvest');
  await click(screen.getByRole('button', { name: 'Load sample products' }));
  expect(db.t.product.size).toBe(13);
  expect(toastText()).toBe('Added 13 sample products');
});

test('if the server cannot be reached the person sees a message and can retry', async () => {
  const backend = makeBackend({ token: CUSTOMER_A, fail: true });
  jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<App backend={backend} />);
  await settle();
  expect(screen.getByText("Couldn't reach the farm. Check your connection and try again.")).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  console.error.mockRestore();
});

test('S3 photo paths are turned into links before showing', async () => {
  await api.act({ action: 'saveProduct', payload: { id: 'honey', desc: 'd', note: '', img: ['product-photos/jar.jpg', 'product-photos/jar2.jpg'] }, isFarmer: true });
  await open({ token: CUSTOMER_A });
  await settle();
  const card = screen.getByRole('heading', { name: 'Wildflower honey' }).closest('article');
  expect(within(card).getAllByRole('img').map(i => i.getAttribute('src')).filter(Boolean)).toContain('https://photos.example/product-photos/jar.jpg');
});
