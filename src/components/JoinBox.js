import React, { useRef, useState } from 'react';
import { useApp } from '../context/AppContext';

/* Mailing-list sign-up (shown on Browse and About). */
export default function JoinBox() {
  const { S, i18n: { t }, joinList, unsub } = useApp();
  const [email, setEmail] = useState('');
  const [err, setErr] = useState('');
  const input = useRef();

  if (S.myEmail) {
    return (
      <>
        <div><h3>{t('join_h')}</h3><p className="ok">{t('joined', { e: S.myEmail })}</p></div>
        <div><button type="button" className="ghost" style={{ background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,.5)' }} onClick={unsub}>{t('unsub')}</button></div>
      </>
    );
  }
  const submit = async e => {
    e.preventDefault();
    const v = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setErr(t('bad_email')); input.current.focus(); return; }
    const problem = await joinList(v);
    if (problem) setErr(problem);
  };
  return (
    <>
      <div><h3>{t('join_h')}</h3><p>{t('join_p')}</p></div>
      <form noValidate onSubmit={submit}>
        <input ref={input} type="email" aria-label={t('email')} placeholder={t('email')} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        <button type="submit">{t('join_btn')}</button>
        <p className="ok" hidden={!err} style={{ flexBasis: '100%', margin: 0 }}>{err}</p>
      </form>
    </>
  );
}
