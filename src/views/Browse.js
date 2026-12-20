import React, { useState } from 'react';
import JoinBox from '../components/JoinBox';
import Pic from '../components/Pic';
import Stepper from '../components/Stepper';
import { useApp } from '../context/AppContext';
import { CATS, catOn, shots, visible } from '../lib/logic';
import { money } from '../lib/util';

function ProductCard({ p }) {
  const { S, step, i18n: { t, nameL, descL, noteL, catL, unitL, freshL } } = useApp();
  const [shot, setShot] = useState(0);
  const inCart = S.cart[p.id] || 0, n = shots(p), out = p.left <= 0 && !inCart;
  return (
    <article className={'card' + (out ? ' out' : '')}>
      <div className="ph">
        <div className="shots" onScroll={e => setShot(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
          <Pic p={p} />{n > 1 && <Pic p={p} zoom />}
        </div>
        {n > 1 && <div className="dots"><i className={shot === 0 ? 'on' : ''} /><i className={shot === 1 ? 'on' : ''} /></div>}
        <span className="fresh">{freshL(p.fresh || 'Just posted')}</span>
      </div>
      <div className="body">
        <div className="top"><h3>{nameL(p)}</h3><span className="price">{money(p.price)} <small>/ {unitL(p.unit)}</small></span></div>
        {descL(p) ? <p className="desc">{descL(p)}</p> : null}
        {noteL(p) ? <p className="note"><b>{t('farmer_note')}</b>{noteL(p)}</p> : null}
        <span className="left">{p.left > 0 ? t('left', { n: p.left }) : t('sold')} · {catL(p.cat)}</span>
        <div className="act">
          {inCart
            ? <Stepper id={p.id} q={inCart} label={t('in_cart')} />
            : <button type="button" className="add" disabled={out} onClick={() => step(p.id, 1)}>{out ? t('sold_btn') : t('add')}</button>}
        </div>
      </div>
    </article>
  );
}

export default function Browse() {
  const { S, setQ, setCat, go, i18n: { t, catL, nameL, descL } } = useApp();
  const cats = CATS.filter(c => catOn(S, c));
  const cat = S.cat !== 'All' && !catOn(S, S.cat) ? 'All' : S.cat;
  const q = S.q.trim().toLowerCase();
  const list = S.items.filter(p => visible(p) && catOn(S, p.cat) && (cat === 'All' || p.cat === cat)
    && (!q || [p.name, nameL(p), p.desc, descL(p), p.cat, catL(p.cat)].join(' ').toLowerCase().includes(q)));

  let grid;
  if (!cats.length) {
    grid = (
      <div className="panel empty" style={{ gridColumn: '1/-1' }}>
        <h2 className="h2">{t('allhidden')}</h2>
        <button type="button" className="add" style={{ maxWidth: 260 }} onClick={() => go('prefs')}>{t('open_prefs')}</button>
      </div>
    );
  } else if (!S.items.length) {
    grid = <div className="panel empty" style={{ gridColumn: '1/-1' }}><h2 className="h2">{t('empty_farm')}</h2></div>;
  } else if (list.length) {
    grid = list.map(p => <ProductCard key={p.id} p={p} />);
  } else {
    grid = <div className="panel empty" style={{ gridColumn: '1/-1' }}><h2 className="h2">{t('nomatch')}</h2><p>{t('nomatch_p')}</p></div>;
  }

  return (
    <section className="view" id="v-browse">
      <div className="bar">
        <input className="search" id="q" type="search" aria-label="Search" placeholder={t('search')} value={S.q} onChange={e => setQ(e.target.value)} />
        <div className="chips" id="cats" role="toolbar" aria-label="Product categories">
          {cats.length ? ['All', ...cats].map(c => (
            <button type="button" key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c === 'All' ? t('all') : catL(c)}</button>
          )) : null}
        </div>
      </div>
      <p className="sample" id="bsample" style={{ margin: '0 0 12px' }}>{t('sample')}</p>
      <div className="grid" id="grid">{grid}</div>
      <div className="join" id="joinB"><JoinBox /></div>
    </section>
  );
}
