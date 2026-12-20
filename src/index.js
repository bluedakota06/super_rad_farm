import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import App from './App';

const root = ReactDOM.createRoot(document.getElementById('root'));

/* If the site has an amplify_outputs.json next to it (created when the AWS backend is deployed), use AWS.
   Otherwise run as a browser-only demo. */
async function findOutputs() {
  try {
    const res = await fetch(`${process.env.PUBLIC_URL || ''}/amplify_outputs.json`, { cache: 'no-store' });
    if (!res.ok) return null;
    const outputs = await res.json();
    return outputs && outputs.data ? outputs : null;
  } catch (e) {
    return null; // no file, or the host answered with a web page instead: demo mode
  }
}

async function start() {
  const outputs = await findOutputs();
  // If the file exists but AWS cannot be set up, say so instead of silently falling back to the demo.
  const backend = outputs ? (await import('./api/cloudBackend')).createCloudBackend(outputs) : null;
  root.render(
    <React.StrictMode>
      <App backend={backend} />
    </React.StrictMode>
  );
}

start().catch(e => {
  console.error(e);
  root.render(
    <main className="wrap"><div className="banner"><span><b>Something went wrong loading the app.</b> Please screenshot this: {String(e && e.message ? e.message : e)}</span></div></main>
  );
});
