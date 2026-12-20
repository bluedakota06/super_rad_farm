import React from 'react';
import { useApp } from '../context/AppContext';

/* Top bar: farm name, Customer / Farmer switch and the preferences gear. */
const Header = () => {
  const { S, i18n: { t, LANG }, setRole, go } = useApp();
  const customer = S.role === 'customer';
  const tab = customer ? S.tab : S.ftab;
  return (
    <header>
      <div className="wrap">
        <svg width="52" height="52" viewBox="0 0 48 48" aria-hidden="true"><path d="M7 25 L13 13 L24 8 L35 13 L41 25" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /><path d="M10.5 22 V40 H37.5 V22" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /><rect x="19" y="27" width="10" height="13" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" /><path d="M19.5 27.5l9 12M28.5 27.5l-9 12" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" /><g fill="#fff"><rect x="21.2" y="15" width="2.4" height="2.4" rx=".5" /><rect x="24.4" y="15" width="2.4" height="2.4" rx=".5" /><rect x="21.2" y="18.2" width="2.4" height="2.4" rx=".5" /><rect x="24.4" y="18.2" width="2.4" height="2.4" rx=".5" /></g></svg>
        <div className="id"><h1>Super Rad Farm</h1><p id="sub">{customer ? t('sub') : 'Farm dashboard'}</p></div>
        <div className="hr">
          <div className="roles" role="group" aria-label="View as">
            <button type="button" id="rC" aria-pressed={customer} onClick={() => setRole('customer')}>{customer ? t('customer') : 'Customer'}</button>
            <button type="button" id="rF" aria-pressed={!customer} onClick={() => setRole('farmer')}>{customer && LANG === 'zh' ? '农场' : 'Farmer'}</button>
          </div>
          <button type="button" className="gear" id="gear" hidden={!customer} aria-label={t('prefs')} aria-current={tab === 'prefs' ? 'page' : undefined} onClick={() => go('prefs')}>
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
          </button>
        </div>
      </div>
    </header>
  );
};

export default Header;
