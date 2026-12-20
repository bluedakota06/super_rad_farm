import React, { useEffect, useState } from 'react';
import { Authenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import { fetchAuthSession } from 'aws-amplify/auth';
import { useApp } from '../context/AppContext';

/* After sign-in, makes sure the account is in the "farmer" group, then shows the farmer screens. */
function GroupCheck({ user, signOut, children }) {
  const { refresh } = useApp();
  const [isFarmer, setIsFarmer] = useState(null);

  useEffect(() => {
    let live = true;
    fetchAuthSession({ forceRefresh: true }).then(session => {
      const groups = session.tokens && session.tokens.accessToken && session.tokens.accessToken.payload['cognito:groups'];
      const ok = Array.isArray(groups) && groups.includes('farmer');
      if (!live) return;
      setIsFarmer(ok);
      if (ok) refresh(); // now that we are signed in, load the farmer's view of the data
    }, () => { if (live) setIsFarmer(false); });
    return () => { live = false; };
  }, [refresh]);

  if (isFarmer === null) return <p className="desc" role="status">Checking your account…</p>;
  if (!isFarmer) {
    return (
      <div className="panel empty">
        <h2 className="h2">This account is not set up as the farmer</h2>
        <p>Ask the person who runs the site to add you to the “farmer” group, then sign in again.</p>
        <button type="button" className="ghost" onClick={signOut}>Sign out</button>
      </div>
    );
  }
  return (
    <>
      <div className="who">
        <span>{(user && user.signInDetails && user.signInDetails.loginId) || 'Signed in'}</span>
        <button type="button" className="linkb" onClick={signOut}>Sign out</button>
      </div>
      {children}
    </>
  );
}

export default function FarmerGate({ children }) {
  return (
    <Authenticator hideSignUp>
      {({ signOut, user }) => <GroupCheck user={user} signOut={signOut}>{children}</GroupCheck>}
    </Authenticator>
  );
}
