import React, { useState } from 'react';
import CommitInput from '../components/CommitInput';
import Photo from '../components/Photo';
import Pic from '../components/Pic';
import { useApp } from '../context/AppContext';
import { CATS, reserved } from '../lib/logic';
import { parse, shrink, today, ymd } from '../lib/util';

/* Inline editor for description, note and photos of one product. */
function Editor({ p }) {
  const { esave, ecancel } = useApp();
  const [desc, setDesc] = useState(p.desc || '');
  const [note, setNote] = useState(p.note || '');
  const [photos, setPhotos] = useState((p.img || []).slice());
  const [fileKey, setFileKey] = useState(0);

  const onFiles = async e => {
    const files = [...e.target.files], out = [];
    for (const f of files.slice(0, 2)) { try { out.push(await shrink(f)); } catch (er) { /* skip unreadable file */ } }
    if (out.length) setPhotos(ph => ((ph.length >= 2 || out.length >= 2) ? out.slice(0, 2) : ph.concat(out).slice(0, 2)));
    setFileKey(k => k + 1);
  };
  return (
    <div className="adj" style={{ gridColumn: '1/-1', marginTop: 0 }}>
      <b>Edit {p.name}</b>
      <label htmlFor="eDesc">Short description</label>
      <textarea id="eDesc" value={desc} onChange={e => setDesc(e.target.value)} />
      <label htmlFor="eNote">Note from the farmer</label>
      <textarea id="eNote" autoFocus value={note} onChange={e => setNote(e.target.value)} />
      <label>Photos</label>
      <div className="fileprev">
        {photos.length ? photos.map((src, i) => (
          <figure key={i}><Photo src={src} alt={`Upload ${i + 1}`} /><button type="button" className="linkb" onClick={() => setPhotos(ph => ph.filter((_, j) => j !== i))}>Remove</button></figure>
        )) : <figure><Pic p={Object.assign({}, p, { img: null })} /><small className="left">No photo, a drawing shows instead</small></figure>}
      </div>
      <label htmlFor="ePhoto">{photos.length >= 2 ? 'Replace photos (up to 2)' : 'Add a photo (up to 2)'}</label>
      <input key={fileKey} id="ePhoto" type="file" accept="image/*" multiple={photos.length >= 2} onChange={onFiles} />
      <div className="btns">
        <button type="button" className="solid" onClick={() => esave(p.id, { desc, note, photos })}>Save changes</button>
        <button type="button" className="ghost" onClick={ecancel}>Cancel</button>
      </div>
    </div>
  );
}

function HRow({ p }) {
  const { S, UI, hstep, hfield, hedit, hpause, hextend } = useApp();
  const r = reserved(S, p.id), exp = p.until < ymd(today());
  const s = p.paused ? ['Paused', 'warn'] : exp ? ['Expired', 'bad'] : p.left <= 0 ? ['Sold out', 'bad'] : ['For sale', ''];
  return (
    <div className="hrow">
      <div className="th"><Pic p={p} /></div>
      <div>
        <div className="top"><h3>{p.name}</h3><span className={'pill ' + s[1]}>{s[0]}</span></div>
        <span className="left">{p.unit} · {r} reserved in open orders · until {parse(p.until).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
        {p.note && UI.edit !== p.id ? <p className="note" style={{ marginTop: 8 }}><b>Note from the farmer</b>{p.note}</p> : null}
        <div className="ctrl">
          <div>
            <label htmlFor={'lq-' + p.id}>Left to sell</label>
            <div className="step">
              <button type="button" aria-label="One less" onClick={() => hstep(p.id, -1)}>−</button>
              <CommitInput id={'lq-' + p.id} type="number" min="0" inputMode="numeric" value={p.left} onCommit={v => hfield(p.id, 'left', v)} />
              <button type="button" aria-label="One more" onClick={() => hstep(p.id, 1)}>+</button>
            </div>
          </div>
          <div className="pr">
            <label htmlFor={'lp-' + p.id}>Price ($)</label>
            <CommitInput id={'lp-' + p.id} type="number" min="0.25" step="0.25" inputMode="decimal" value={p.price.toFixed(2)} onCommit={v => hfield(p.id, 'price', v)} />
          </div>
          <button type="button" className="ghost" onClick={() => hedit(p.id)}>Edit</button>
          <button type="button" className="ghost" onClick={() => hpause(p.id)}>{p.paused ? 'Resume' : 'Pause'}</button>
          {exp ? <button type="button" className="ghost" onClick={() => hextend(p.id)}>Extend a week</button> : null}
        </div>
      </div>
      {UI.edit === p.id ? <Editor p={p} /> : null}
    </div>
  );
}

export default function Harvest() {
  const { S, go, hcat, cloud, loadSample } = useApp();
  const cats = S.hcat === 'All' ? CATS : [S.hcat];
  const groups = cats.map(c => [c, S.items.filter(p => p.cat === c)]).filter(([, l]) => l.length);
  return (
    <section className="view" id="v-harvest">
      <div className="ohead"><h2 className="h2">My harvest</h2><button type="button" className="solid" onClick={() => go('post')}>+ Post harvest</button></div>
      <p className="desc" style={{ margin: '-6px 0 4px' }}>Change what's left, the price, or pause an item. Tap Edit to change the note, description or photos. Customers see changes right away.</p>
      <div className="chips" role="toolbar" aria-label="Filter by category">
        {['All', ...CATS].map(c => (
          <button type="button" key={c} className="chip" aria-pressed={S.hcat === c} onClick={() => hcat(c)}>
            {c === 'All' ? 'All categories' : c} ({c === 'All' ? S.items.length : S.items.filter(p => p.cat === c).length})
          </button>
        ))}
      </div>
      {!S.items.length && cloud ? (
        <div className="panel empty">
          <p>No products yet. Load the sample products to try the app, or post your first harvest.</p>
          <div className="btns" style={{ justifyContent: 'center' }}>
            <button type="button" className="ghost" onClick={loadSample}>Load sample products</button>
            <button type="button" className="solid" onClick={() => go('post')}>Post harvest</button>
          </div>
        </div>
      ) : groups.length ? groups.map(([c, l]) => (
        <div className="panel" key={c} style={{ marginTop: 8, marginBottom: 14 }}>
          <h3 style={{ fontSize: 22 }}>{c}</h3>
          {l.map(p => <HRow key={p.id} p={p} />)}
        </div>
      )) : (
        <div className="panel empty"><p>No items in this category yet.</p><button type="button" className="solid" onClick={() => go('post')}>Post harvest</button></div>
      )}
    </section>
  );
}
