import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { CATS } from '../lib/logic';
import { plus, shrink } from '../lib/util';

const blank = hcat => ({ name: '', cat: hcat !== 'All' ? hcat : CATS[0], until: plus(6), qty: '10', unit: 'bunch', price: '3.00', desc: '', note: '' });

/* The "Post harvest" form. */
export default function PostHarvest() {
  const { S, addProduct, busy } = useApp();
  const [f, setF] = useState(() => blank(S.hcat));
  const [photos, setPhotos] = useState([]);
    const [err, setErr] = useState('');
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value }));

  const onFiles = async e => {
    const files = [...e.target.files].slice(0, 2), out = [];
    for (const file of files) { try { out.push(await shrink(file)); } catch (er) { /* skip unreadable file */ } }
    setPhotos(out);
  };
  const submit = async e => {
    e.preventDefault();
    const name = f.name.trim(), qty = Math.floor(+f.qty), price = Math.round(+f.price * 100) / 100;
    const bad = [!name && 'the item name', !(qty > 0) && 'a quantity', !(price > 0) && 'a price', !f.until && 'an end date'].filter(Boolean);
    if (bad.length) { setErr('Please add ' + bad.join(', ') + '.'); return; }
    setErr('');
    const problem = await addProduct({ name, cat: f.cat, price, unit: f.unit, left: qty, until: f.until, desc: f.desc.trim(), note: f.note.trim(), photos });
    if (problem) setErr(problem);
  };

  return (
    <section className="view" id="v-post">
      <div className="cols">
        <form className="panel" id="pf" noValidate onSubmit={submit}>
          <h2 className="h2">Post harvest</h2>
          <label htmlFor="pName">Crop or item</label>
          <input id="pName" placeholder="e.g. Purple top turnips" value={f.name} onChange={set('name')} />
          <div className="two">
            <div><label htmlFor="pCat">Category</label><select id="pCat" value={f.cat} onChange={set('cat')}>{CATS.map(c => <option key={c}>{c}</option>)}</select></div>
            <div><label htmlFor="pUntil">Available until</label><input id="pUntil" type="date" value={f.until} onChange={set('until')} /></div>
          </div>
          <div className="two">
            <div><label htmlFor="pQty">Quantity</label><input id="pQty" type="number" min="1" inputMode="numeric" value={f.qty} onChange={set('qty')} /></div>
            <div>
              <label htmlFor="pUnit">Unit</label>
              <select id="pUnit" value={f.unit} onChange={set('unit')}>{['bunch', 'lb', 'half lb', 'dozen', 'pack', 'jar', 'each'].map(u => <option key={u}>{u}</option>)}</select>
            </div>
          </div>
          <label htmlFor="pPrice">Your price per unit ($)</label>
          <input id="pPrice" type="number" min="0.25" step="0.25" inputMode="decimal" value={f.price} onChange={set('price')} />
          <label htmlFor="pDesc">Short description</label>
          <textarea id="pDesc" placeholder="Size, variety, how it's grown" value={f.desc} onChange={set('desc')} />
          <label htmlFor="pNote">Note from the farmer</label>
          <textarea id="pNote" placeholder="Cooking tip, storage, how it tastes this week" value={f.note} onChange={set('note')} />
          <label htmlFor="pPhoto">Photos (up to 2)</label>
          <input id="pPhoto" type="file" accept="image/*" multiple onChange={onFiles} />
          <div className="fileprev" id="pPrev">{photos.map((s, i) => <figure key={i}><img src={s} alt={`Upload ${i + 1} preview`} /></figure>)}</div>
          <p className="err" id="perr" hidden={!err}>{err}</p>
          <button className="big" type="submit" disabled={busy > 0}>Post to customers</button>
        </form>
        <div className="panel">
          <h3 style={{ fontSize: 22, marginBottom: 8 }}>What customers see</h3>
          <p className="desc">Your post appears on Browse right away, with your photo, price, how many are left and your note. You can change the note, description and photos later from My harvest. Stock goes down as people order and comes back if you short or cancel an order.</p>
          <p className="sample">Photos stay in this browser for the demo.</p>
        </div>
      </div>
    </section>
  );
}
