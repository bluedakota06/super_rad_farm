import React from 'react';
import { useApp } from '../context/AppContext';

/* The message that pops up at the bottom, and a thin moving bar at the top while the server is working. */
export default function Toast() {
  const { toastState, busy } = useApp();
  return (
    <>
      <div className="busy" hidden={!busy} aria-hidden="true" />
      <div className={'toast' + (toastState.on ? ' on' : '')} id="toast" role="status">{toastState.msg}</div>
    </>
  );
}
