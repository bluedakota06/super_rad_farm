import React from 'react';
import { useApp } from '../context/AppContext';
import { CATS, catOn, visible } from '../lib/logic';

export default function Prefs() {
  const { S, setLang, toggleCat, i18n: { t, LANG, catL } } = useApp();
  return (
    <section className="view prefs" id="v-prefs">
      <h2 className="h2">{t('pr_h')}</h2>
      <div className="cols">
        <div className="panel">
          <h3 style={{ fontSize: 22 }}>{t('pr_lang')}</h3>
          <div className="opts" style={{ marginTop: 12 }}>
            {[['en', 'English'], ['zh', '中文（简体）']].map(([k, l]) => (
              <label key={k} className={'opt' + (LANG === k ? ' on' : '')}>
                <input type="radio" name="lang" value={k} checked={LANG === k} onChange={() => setLang(k)} />
                <span><b>{l}</b></span>
              </label>
            ))}
          </div>
          {LANG === 'zh' ? <p className="sample">{t('pr_note')}</p> : null}
        </div>
        <div className="panel">
          <h3 style={{ fontSize: 22 }}>{t('pr_cats')}</h3>
          <p className="desc" style={{ marginTop: 6 }}>{t('pr_cats_p')}</p>
          {CATS.map(c => (
            <label className="tog" key={c}>
              <span>{catL(c)}<small>{t('pr_items', { n: S.items.filter(p => p.cat === c && visible(p)).length })}</small></span>
              <input type="checkbox" checked={catOn(S, c)} aria-label={catL(c)} onChange={e => toggleCat(c, e.target.checked)} />
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}
