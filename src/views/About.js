import React from 'react';
import JoinBox from '../components/JoinBox';
import { useApp } from '../context/AppContext';
import { FARM_PHONE, MARKET } from '../data/words';

export default function About() {
  const { i18n: { t } } = useApp();
  return (
    <section className="view about" id="v-about">
      <div className="hero"><svg viewBox="0 0 800 260" role="img" aria-label="Illustration of a green barn among rows of crops">
        <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bfe3f0" /><stop offset="1" stopColor="#eaf6ee" /></linearGradient></defs>
        <rect width="800" height="260" fill="url(#sky)" />
        <circle cx="690" cy="60" r="30" fill="#ffd84a" />
        <path d="M0 150 Q200 100 420 140 T800 120 V260 H0z" fill="#8cc78f" />
        <path d="M0 175 Q260 140 520 170 T800 160 V260 H0z" fill="#4f9a5c" />
        <path d="M0 260 L300 185 L800 200 V260z" fill="#2f7a42" />
        <g stroke="#1f5c35" strokeWidth="5" opacity=".55"><path d="M40 260 330 190" /><path d="M160 260 380 192" /><path d="M280 260 430 194" /><path d="M400 260 480 196" /><path d="M520 260 530 198" /><path d="M640 260 580 199" /></g>
        <g transform="translate(455 62)"><path d="M0 62 L22 24 L75 0 L128 24 L150 62 V140 H0z" fill="#075a32" /><path d="M-8 66 L20 20 L75-5 L130 20 L158 66" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" /><path d="M8 58 V140 H142 V58" fill="none" stroke="#fff" strokeWidth="7" strokeLinejoin="round" /><rect x="50" y="80" width="50" height="60" fill="none" stroke="#fff" strokeWidth="6" /><path d="M53 83l44 54M97 83l-44 54" stroke="#fff" strokeWidth="5" strokeLinecap="round" /><g fill="#fff"><rect x="63" y="32" width="11" height="11" rx="2" /><rect x="77" y="32" width="11" height="11" rx="2" /><rect x="63" y="46" width="11" height="11" rx="2" /><rect x="77" y="46" width="11" height="11" rx="2" /></g></g>
        <g transform="translate(628 122)"><rect width="34" height="80" rx="17" fill="#d9dfe3" /><rect width="34" height="80" rx="17" fill="none" stroke="#aab4ba" strokeWidth="3" /><path d="M0 18h34M0 36h34M0 54h34" stroke="#aab4ba" strokeWidth="2" /></g>
      </svg></div>
      <div id="aboutBody">
        <div className="cols">
          <div className="panel">
            <h2>{t('a_h')}</h2><p>{t('a_p')}</p>
            <h3 style={{ marginTop: 18 }}>{t('a_prod')}</h3>
            <div className="tags">{t('tags').map(x => <span key={x}>{x}</span>)}</div>
            <p className="sample">{t('a_sample')}</p>
          </div>
          <div className="panel">
            <h3>{t('a_where')}</h3>
            <div className="loc"><b>{MARKET}</b><span>{t('a_mkt_s')}</span></div>
            <div className="loc"><b>{t('a_stand')}</b><span>{t('a_stand_s')}</span></div>
            <div className="loc"><b>{t('a_door')}</b><span>{t('a_door_s')}</span></div>
            <div className="loc" style={{ border: 0 }}><b>{t('a_call')}</b><span>{FARM_PHONE}</span></div>
          </div>
          <div>
            <div className="promo"><b>{t('p1')}</b>{t('p1s')}</div>
            <div className="promo lt"><b>{t('p2')}</b>{t('p2s')}</div>
          </div>
        </div>
        <div className="join"><JoinBox /></div>
      </div>
    </section>
  );
}
