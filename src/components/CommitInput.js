import React, { useEffect, useState } from 'react';

/* A number box that saves when you leave it or press Enter (like the original's "change" event),
   waits for the save to finish, then shows the saved value. `onCommit` may return a promise. */
export default function CommitInput({ value, onCommit, ...rest }) {
  const [text, setText] = useState(String(value));
  const [rev, setRev] = useState(0);
  useEffect(() => { setText(String(value)); }, [value, rev]);
  const commit = () => {
    if (text === String(value)) return;
    Promise.resolve(onCommit(text)).finally(() => setRev(r => r + 1));
  };
  return (
    <input
      {...rest}
      value={text}
      onChange={e => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
    />
  );
}
