import React from 'react';
import { useApp } from '../context/AppContext';

/* Green strip under the header that tells customers where to find the farm on Saturdays. */
export default function MarketBar() {
  const { S, i18n: { t } } = useApp();
  return (
    <div className="mkt" id="mkt" hidden={S.role === 'farmer'}>
      <div className="wrap">
        <svg viewBox="0 0 24 24"><path d="M3 10l2-6h14l2 6" /><path d="M3 10h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" /><path d="M5 14v6h14v-6" /></svg>
        <span id="mktT">{t('mkt')}</span>
      </div>
    </div>
  );
}
