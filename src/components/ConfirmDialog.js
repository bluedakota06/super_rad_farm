import React, { useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { count } from '../lib/util';

/* "Cancel order?" confirmation. Opens when UI.pend holds an order number. */
export default function ConfirmDialog() {
  const { S, UI, i18n: { t }, closeDialog, confirmCancel } = useApp();
  const open = UI.pend != null;
  useEffect(() => {
    if (!open) return undefined;
    const onKey = e => { if (e.key === 'Escape') closeDialog(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, closeDialog]);
  if (!open) return null;
  const o = S.orders.find(x => x.id === UI.pend);
  return (
    <div className="scrim" id="scrim" onClick={e => { if (e.target === e.currentTarget) closeDialog(); }}>
      <div className="dlg" role="dialog" aria-modal="true" aria-labelledby="dlgT">
        <h3 id="dlgT">{t('dlg_t')}</h3>
        <p id="dlgP">{t('dlg_p', { n: UI.pend, c: o ? count(o.items) : 0 })}</p>
        <div className="btns">
          <button type="button" className="ghost" id="dlgNo" autoFocus onClick={closeDialog}>{t('dlg_no')}</button>
          <button type="button" className="ghost danger" id="dlgYes" onClick={confirmCancel}>{t('dlg_yes')}</button>
        </div>
      </div>
    </div>
  );
}
