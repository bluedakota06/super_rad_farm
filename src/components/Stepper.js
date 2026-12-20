import React from 'react';
import { useApp } from '../context/AppContext';
import { capFor } from '../lib/logic';

/* The − 2 + control used in Browse and the cart. */
export default function Stepper({ id, q, label }) {
  const { S, step } = useApp();
  const cap = capFor(S, id);
  return (
    <div className="step">
      <button type="button" aria-label="−1" disabled={q <= 0} onClick={() => step(id, -1)}>−</button>
      <span>{q}{label ? ' ' + label : ''}</span>
      <button type="button" aria-label="+1" disabled={q >= cap} onClick={() => step(id, 1)}>+</button>
    </div>
  );
}
