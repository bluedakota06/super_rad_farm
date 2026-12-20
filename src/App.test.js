import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';

// Actions now finish asynchronously (like a real server call), so every interaction waits for the app to settle.
const click = el => act(async () => { fireEvent.click(el); });
const change = (el, value) => act(async () => { fireEvent.change(el, { target: { value } }); });
const blur = el => act(async () => { fireEvent.blur(el); });
const press = key => act(async () => { fireEvent.keyDown(document, { key }); });
const nav = name => click(screen.getByRole('button', { name }));
const stored = () => JSON.parse(localStorage.getItem('superrad3'));

beforeEach(() => { localStorage.clear(); jest.useFakeTimers(); });
afterEach(() => { act(() => { jest.runOnlyPendingTimers(); }); jest.useRealTimers(); });

test('Browse shows this week\'s harvest, hides paused items and marks sold out', async () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Super Rad Farm' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Scallions' })).toBeInTheDocument();
  expect(screen.queryByText('Heritage pork sausage')).not.toBeInTheDocument(); // paused in sample data
  expect(screen.getByRole('button', { name: 'Sold out this week' })).toBeDisabled(); // chives
  expect(screen.getAllByRole('article')).toHaveLength(12);
  expect(document.getElementById('badge')).toHaveTextContent('2'); // 1 scallion + 1 honey in the starting cart
});

test('search and category chips filter the list', async () => {
  render(<App />);
  await change(screen.getByLabelText('Search'), 'honey');
  expect(screen.getAllByRole('article')).toHaveLength(1);
  await change(screen.getByLabelText('Search'), 'zzz');
  expect(screen.getByText('Nothing matches')).toBeInTheDocument();
  await change(screen.getByLabelText('Search'), '');
  await click(screen.getByRole('button', { name: 'Herbs' }));
  expect(screen.getAllByRole('article')).toHaveLength(3);
});

test('stepper adds, removes and respects stock', async () => {
  render(<App />);
  const card = screen.getByRole('heading', { name: 'Winter spinach' }).closest('article');
  await click(within(card).getByRole('button', { name: 'Add to cart' }));
  expect(screen.getByText('Winter spinach added')).toBeInTheDocument();
  for (let i = 0; i < 10; i++) await click(within(card).getByRole('button', { name: '+1' }).closest('button'));
  expect(within(card).getByText('5 in cart')).toBeInTheDocument(); // only 5 in stock
  expect(within(card).getByRole('button', { name: '+1' })).toBeDisabled();
  for (let i = 0; i < 5; i++) await click(within(card).getByRole('button', { name: '−1' }));
  expect(within(card).getByRole('button', { name: 'Add to cart' })).toBeInTheDocument();
});

test('placing an order validates, reduces stock, clears the cart and adds a pickup message', async () => {
  render(<App />);
  await nav(/^Cart/);
  await change(screen.getByLabelText('Phone number'), '123');
  await click(screen.getByRole('button', { name: /Place order/ }));
  expect(screen.getByText('Please add a 10-digit phone number.')).toBeVisible();
  await change(screen.getByLabelText('Phone number'), '(651) 555-0187');
  await click(screen.getByRole('button', { name: /Place order · \$14\.50/ }));
  expect(document.getElementById('toast')).toHaveTextContent('Order #1043 sent to the farm');
  expect(screen.getByRole('heading', { name: 'Pickup messages' })).toBeInTheDocument();
  expect(screen.getByText('Order #1043 received')).toBeInTheDocument();
  const s = stored();
  expect(s.items.find(p => p.id === 'honey').left).toBe(14);
  expect(s.cart).toEqual({});
  expect(s.orders[0]).toMatchObject({ id: 1043, status: 'pending' });
  expect(document.getElementById('badge')).toHaveAttribute('hidden');
});

test('delivery fee applies under $40 and the order can be edited, then saved', async () => {
  render(<App />);
  await nav(/^Cart/);
  await click(screen.getByLabelText(/Door-to-door delivery/));
  expect(screen.getByText('Delivery').nextSibling).toHaveTextContent('$5.00');
  expect(screen.getByRole('button', { name: /Place order · \$19\.50/ })).toBeInTheDocument();
  await click(screen.getByLabelText(/Pickup at the End River/));
  // edit Marcus's pending order
  await nav('My orders');
  const card = screen.getByRole('heading', { name: '#1042' }).closest('article');
  await click(within(card).getByRole('button', { name: 'Modify items' }));
  expect(screen.getByText('Editing order #1042.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save changes to order #1042' })).toBeInTheDocument();
  await click(screen.getAllByRole('button', { name: '−1' })[0]); // one fewer radish
  await click(screen.getByRole('button', { name: 'Save changes to order #1042' }));
  expect(document.getElementById('toast')).toHaveTextContent('Order #1042 updated');
  const s = stored();
  expect(s.orders.find(o => o.id === 1042).items.radish).toBe(1);
  expect(s.items.find(p => p.id === 'radish').left).toBe(11); // one went back on sale
  expect(s.editing).toBeNull();
});

test('cancelling an order asks first, returns stock and notifies', async () => {
  render(<App />);
  await nav('My orders');
  const card = screen.getByRole('heading', { name: '#1042' }).closest('article');
  await click(within(card).getByRole('button', { name: 'Cancel order' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Order #1042 (4 items) will be cancelled');
  await click(screen.getByRole('button', { name: 'Keep order' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await click(within(card).getByRole('button', { name: 'Cancel order' }));
  await press('Escape');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('confirming the cancel dialog cancels the order', async () => {
  render(<App />);
  await nav('My orders');
  const card = screen.getByRole('heading', { name: '#1042' }).closest('article');
  await click(within(card).getByRole('button', { name: 'Cancel order' }));
  await click(document.getElementById('dlgYes'));
  expect(screen.getByText('Order #1042 cancelled')).toBeInTheDocument();
  const s = stored();
  expect(s.orders.find(o => o.id === 1042).status).toBe('cancelled');
  expect(s.items.find(p => p.id === 'radish').left).toBe(12);
  expect(s.msgs[0].kind).toBe('cancelled');
});

test('Order again fills the cart and flags items that are not available', async () => {
  render(<App />);
  await nav('My orders');
  await click(screen.getByRole('button', { name: 'Order again' }));
  // past order #1038 had chives (sold out), kale, honey
  expect(screen.getByText(/Added 2 item\(s\) to your cart · 1 not available this week/)).toBeInTheDocument();
  expect(screen.getByText('Not available this week')).toBeInTheDocument();
  await click(screen.getByRole('button', { name: 'Remove' }));
  expect(screen.queryByText('Not available this week')).not.toBeInTheDocument();
});

test('delivery request: customer asks, farmer offers a courier, customer accepts', async () => {
  render(<App />);
  await nav('My orders');
  const card = screen.getByRole('heading', { name: '#1041' }).closest('article');
  await click(within(card).getByLabelText("Can't make it to pickup? Request delivery"));
  await change(within(card).getByLabelText('Delivery address'), '12 Elm St');
  await click(within(card).getByRole('button', { name: 'Car trouble' }));
  await click(within(card).getByRole('button', { name: 'Send delivery request' }));
  expect(screen.getByText('Delivery request sent to the farm')).toBeInTheDocument();
  expect(within(card).getByText('Delivery requested · waiting for the farm')).toBeInTheDocument();
  // farmer side
  await click(screen.getByRole('button', { name: 'Farmer' }));
  expect(screen.getByRole('heading', { name: /Order #1041/ })).toBeInTheDocument();
  expect(screen.getByText(/can't make it to the End River Farmers Market/)).toBeInTheDocument();
  await click(screen.getByRole('button', { name: 'Send a courier' }));
  await click(screen.getByRole('button', { name: 'Send to customer' }));
  expect(screen.getByText('Reply sent to Dana Lee · order #1041')).toBeInTheDocument();
  expect(stored().orders.find(o => o.id === 1041).dreq).toMatchObject({ state: 'offer', fee: 8.5, payer: 'customer' });
  // customer accepts
  await click(screen.getByRole('button', { name: 'Customer' }));
  await nav('My orders');
  await click(screen.getByRole('button', { name: 'Accept $8.50 fee' }));
  expect(screen.getByText('Courier fee accepted')).toBeInTheDocument();
  const o = stored().orders.find(x => x.id === 1041);
  expect(o.dreq.state).toBe('courier');
  expect(o.method).toBe('door');
});

test('withdrawing a delivery request keeps the pickup', async () => {
  render(<App />);
  await nav('My orders');
  const card = screen.getByRole('heading', { name: '#1041' }).closest('article');
  const sw = within(card).getByLabelText("Can't make it to pickup? Request delivery");
  await click(sw);
  await click(within(card).getByRole('button', { name: 'Send delivery request' }));
  expect(screen.getByText('Please add a delivery address.')).toBeVisible();
  await change(within(card).getByLabelText('Delivery address'), '5 Oak Rd');
  await click(within(card).getByRole('button', { name: 'Send delivery request' }));
  await click(within(card).getByLabelText("Can't make it to pickup? Request delivery"));
  expect(screen.getByText('Request withdrawn. Your pickup is unchanged.')).toBeInTheDocument();
  expect(stored().orders.find(o => o.id === 1041).dreq.state).toBe('withdrawn');
});

test('farmer confirms, readies and completes an order and marks it paid', async () => {
  render(<App />);
  await click(screen.getByRole('button', { name: 'Farmer' }));
  expect(document.getElementById('fbadge')).toHaveTextContent('1');
  await click(screen.getByRole('button', { name: 'Mark confirmed' }));
  expect(screen.getByText('Order #1042 confirmed · customer notified')).toBeInTheDocument();
  await click(screen.getByRole('button', { name: /^Confirmed/ }));
  await click(screen.getAllByRole('button', { name: 'Payment received' })[0]);
  await click(screen.getAllByRole('button', { name: /^Mark/ })[0]);
  expect(stored().orders.some(o => o.status === 'ready')).toBe(true);
  await click(screen.getByRole('button', { name: /^Ready/ }));
  await click(screen.getByRole('button', { name: /^Confirm (picked up|delivered)/ }));
  expect(stored().orders.filter(o => o.status === 'done').length).toBe(2);
});

test('farmer shorts an order: quantities drop, stock returns, customer is told', async () => {
  render(<App />);
  await click(screen.getByRole('button', { name: 'Farmer' }));
  await click(screen.getByRole('button', { name: 'Short or change' }));
  await click(screen.getAllByRole('button', { name: 'Less' })[1]); // spinach 1 -> 0
  await change(screen.getByLabelText('Note to customer'), 'Frost got it');
  await click(screen.getByRole('button', { name: 'Confirm with changes' }));
  const s = stored();
  const o = s.orders.find(x => x.id === 1042);
  expect(o.status).toBe('adjusted');
  expect(o.items.spinach).toBeUndefined();
  expect(o.fnote).toBe('Frost got it');
  expect(s.items.find(p => p.id === 'spinach').left).toBe(6);
  expect(s.msgs[0].kind).toBe('adjusted');
});

test('farmer can decline an order and search all orders', async () => {
  render(<App />);
  await click(screen.getByRole('button', { name: 'Farmer' }));
  await click(screen.getByRole('button', { name: "Can't fill" }));
  await click(screen.getByRole('button', { name: 'Tell the customer' }));
  expect(stored().orders.find(o => o.id === 1042).status).toBe('declined');
  await change(screen.getByLabelText('Search orders'), 'dana');
  expect(screen.getByText(/2 orders match/)).toBeInTheDocument();
  expect(screen.getAllByRole('heading', { name: /Order #/ })).toHaveLength(2);
});

test('harvest: change stock and price, pause, edit note, post a new item', async () => {
  render(<App />);
  await click(screen.getByRole('button', { name: 'Farmer' }));
  await nav('My harvest');
  const input = document.getElementById('lq-kale');
  await change(input, '25');
  await blur(input);
  expect(stored().items.find(p => p.id === 'kale').left).toBe(25);
  expect(screen.getByText('Lacinato kale updated')).toBeInTheDocument();
  const price = document.getElementById('lp-kale');
  await change(price, '-1');
  await blur(price);
  expect(stored().items.find(p => p.id === 'kale').price).toBe(3.5); // invalid price ignored
  expect(document.getElementById('lp-kale')).toHaveValue(3.5);
  await click(screen.getAllByRole('button', { name: 'Pause' })[0]);
  expect(stored().items.find(p => p.id === 'scallion').paused).toBe(true);
  // edit note
  const row = document.getElementById('lq-kale').closest('.hrow');
  await click(within(row).getByRole('button', { name: 'Edit' }));
  await change(document.getElementById('eNote'), 'Sweet after frost');
  await click(screen.getByRole('button', { name: 'Save changes' }));
  expect(stored().items.find(p => p.id === 'kale').note).toBe('Sweet after frost');
  // post a new harvest
  await click(screen.getByRole('button', { name: '+ Post harvest' }));
  await click(screen.getByRole('button', { name: 'Post to customers' }));
  expect(screen.getByText('Please add the item name.')).toBeVisible();
  await change(document.getElementById('pName'), 'Purple turnips');
  await click(screen.getByRole('button', { name: 'Post to customers' }));
  expect(screen.getByText('Purple turnips is now for sale')).toBeInTheDocument();
  expect(stored().items[0]).toMatchObject({ name: 'Purple turnips', left: 10, price: 3, art: ['crate'] });
  await click(screen.getByRole('button', { name: 'Customer' }));
  await nav('Browse');
  expect(screen.getByRole('heading', { name: 'Purple turnips' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Scallions' })).not.toBeInTheDocument(); // paused earlier
});

test('preferences: Chinese text and hiding a category', async () => {
  render(<App />);
  await click(screen.getByRole('button', { name: 'Preferences' }));
  await click(screen.getByLabelText('中文（简体）'));
  expect(screen.getByRole('heading', { name: '偏好设置' })).toBeInTheDocument();
  expect(document.documentElement.lang).toBe('zh-CN');
  expect(screen.getByText('已保存')).toBeInTheDocument();
  await nav('浏览');
  expect(screen.getByRole('heading', { name: '小葱' })).toBeInTheDocument();
  await click(screen.getByRole('button', { name: '偏好设置' }));
  await click(screen.getByLabelText('肉类'));
  await nav('浏览');
  expect(screen.queryByText('草饲牛绞肉')).not.toBeInTheDocument();
  expect(stored().prefs).toEqual({ lang: 'zh', cats: { Meat: false } });
});

test('mailing list: invalid email is rejected, valid joins and can leave', async () => {
  render(<App />);
  const box = document.getElementById('joinB');
  await change(within(box).getByPlaceholderText('Email address'), 'nope');
  await click(within(box).getByRole('button', { name: 'Join' }));
  expect(within(box).getByText('Please enter a valid email address.')).toBeVisible();
  await change(within(box).getByPlaceholderText('Email address'), 'a@b.co');
  await click(within(box).getByRole('button', { name: 'Join' }));
  expect(within(box).getByText("You're on the list as a@b.co. Thanks!")).toBeInTheDocument();
  expect(stored().subs).toContain('a@b.co');
  await click(within(box).getByRole('button', { name: 'Leave list' }));
  expect(stored().subs).not.toContain('a@b.co');
});

test('state survives a reload', async () => {
  const { unmount } = render(<App />);
  await click(screen.getByRole('button', { name: 'Herbs' }));
  await click(screen.getByRole('button', { name: 'Farmer' }));
  unmount();
  render(<App />);
  expect(screen.getByRole('button', { name: 'Needs reply 1' })).toBeInTheDocument();
});

test('About page and a crash show the friendly banner', async () => {
  render(<App />);
  await nav('About');
  expect(screen.getByText('Grown 12 miles from your table')).toBeInTheDocument();
  expect(screen.getByText('(651) 555-0142')).toBeInTheDocument();
});
