import React from 'react';
import { A } from '../data/art';
import { useApp } from '../context/AppContext';
import Photo from './Photo';

/* A product picture: the photo if there is one, otherwise a drawing. `zoom` shows the close-up. */
export default function Pic({ p, zoom }) {
  const { i18n } = useApp();
  if (!p) return null;
  const nm = i18n.nameL(p) + (zoom ? ' close-up' : '');
  if (p.img && p.img.length) return <Photo src={p.img[zoom && p.img[1] ? 1 : 0]} alt={nm} />;
  const k = (p.art && p.art[0]) || 'crate';
  return (
    <svg viewBox="0 0 200 140" role="img" aria-label={nm}>
      <rect width="200" height="140" fill={p.bg || '#e6f4dc'} />
      <g transform={zoom ? 'translate(-60 -50) scale(1.6)' : undefined} dangerouslySetInnerHTML={{ __html: (A[k] || A.crate)() }} />
    </svg>
  );
}
