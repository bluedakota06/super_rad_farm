import React from 'react';
import BottomNav from './components/BottomNav';
import ConfirmDialog from './components/ConfirmDialog';
import ErrorBoundary from './components/ErrorBoundary';
import Header from './components/Header';
import MarketBar from './components/MarketBar';
import Toast from './components/Toast';
import { AppProvider, useApp } from './context/AppContext';
import About from './views/About';
import Browse from './views/Browse';
import Cart from './views/Cart';
import FarmerOrders from './views/FarmerOrders';
import Harvest from './views/Harvest';
import MyOrders from './views/MyOrders';
import Pickup from './views/Pickup';
import PostHarvest from './views/PostHarvest';
import Prefs from './views/Prefs';

const VIEWS = {
  browse: Browse, order: Cart, open: MyOrders, pickup: Pickup, about: About, prefs: Prefs,
  forders: FarmerOrders, harvest: Harvest, post: PostHarvest,
};

function Shell() {
  const { S, status, refresh, FarmerGate, i18n: { t } } = useApp();
  const View = VIEWS[S.role === 'farmer' ? S.ftab : S.tab] || Browse;
  let body;
  if (status === 'loading') body = <p className="desc" role="status">{t('loading')}</p>;
  else if (status === 'error') {
    body = (
      <div className="banner"><span><b>{t('err_net')}</b></span><button type="button" className="ghost" onClick={refresh}>{t('retry')}</button></div>
    );
  } else if (S.role === 'farmer' && FarmerGate) body = <FarmerGate><View /></FarmerGate>; // cloud mode: the farmer must sign in
  else body = <View />;
  return (
    <>
      <Header />
      <MarketBar />
      <main className="wrap">{body}</main>
      <BottomNav />
      <Toast />
      <ConfirmDialog />
    </>
  );
}

/* `backend` is null for the browser-only demo, or the AWS connection from src/api/cloudBackend.js. */
export default function App({ backend = null }) {
  return (
    <ErrorBoundary>
      <AppProvider backend={backend}><Shell /></AppProvider>
    </ErrorBoundary>
  );
}
