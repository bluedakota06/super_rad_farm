/* The connection to AWS. Only loaded when public/amplify_outputs.json exists (see src/index.js), so the demo
   does not download any of this.

   sync(scope)         what the screens show. scope 'farmer' needs a signed-in farmer; 'customer' shows only this browser's orders
   act(action, data)   do something; resolves to { ok: true, result } or { ok: false, code, detail }
   uploadPhoto(dataUrl) put a photo in S3 and return its path
   resolveUrl(path)    a temporary link for showing an S3 photo */
import { Amplify } from 'aws-amplify';
import { fetchAuthSession } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import { getUrl, uploadData } from 'aws-amplify/storage';
import FarmerGate from '../components/FarmerGate';

const TOKEN_KEY = 'superrad-customer-token';
let memoryToken = null;

/* A private random code that stands in for a customer account. The server stores only a hash of it, and
   customers see their orders by presenting it. Clearing the browser's data loses it (and so the order list). */
function customerToken() {
  if (memoryToken) return memoryToken;
  let t = null;
  try { t = localStorage.getItem(TOKEN_KEY); } catch (e) { /* storage blocked */ }
  if (!t || !/^[A-Za-z0-9_-]{32,200}$/.test(t)) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    t = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(TOKEN_KEY, t); } catch (e) { /* storage blocked: lasts until the page closes */ }
  }
  memoryToken = t;
  return t;
}

const parse = v => (typeof v === 'string' ? JSON.parse(v) : v);

export function createCloudBackend(outputs) {
  Amplify.configure(outputs);
  const client = generateClient();

  /* Signed-in farmer -> user pool. Everyone else -> the guest identity. */
  const authMode = async () => {
    try {
      const s = await fetchAuthSession();
      return s.tokens && s.tokens.accessToken ? 'userPool' : 'identityPool';
    } catch (e) { return 'identityPool'; }
  };
  const unwrap = res => {
    if (res.errors && res.errors.length && res.data == null) throw new Error(res.errors[0].message);
    return parse(res.data);
  };

  const urls = new Map(); // path -> { url, until }
  const TEN_MIN = 10 * 60 * 1000;

  return {
    mode: 'cloud',
    FarmerGate,

    async sync(scope) {
      const r = unwrap(await client.queries.sync({ scope, token: customerToken() }, { authMode: await authMode() }));
      if (!r.ok) {
        if (r.code === 'forbidden') return null; // asked for the farmer's data before signing in
        throw new Error('sync failed: ' + r.code);
      }
      return r.result;
    },

    async act(action, payload) {
      return unwrap(await client.mutations.act(
        { action, payload: JSON.stringify(payload || {}), token: customerToken() },
        { authMode: await authMode() },
      ));
    },

    async uploadPhoto(dataUrl) {
      const blob = await (await fetch(dataUrl)).blob();
      const path = `product-photos/${crypto.randomUUID()}.jpg`;
      await uploadData({ path, data: blob, options: { contentType: 'image/jpeg' } }).result;
      return path;
    },

    async resolveUrl(path) {
      const hit = urls.get(path);
      if (hit && hit.until > Date.now()) return hit.url;
      const { url } = await getUrl({ path, options: { expiresIn: 3600 } });
      const u = url.toString();
      urls.set(path, { url: u, until: Date.now() + TEN_MIN });
      return u;
    },
  };
}
