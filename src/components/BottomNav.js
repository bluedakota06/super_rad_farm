import React from 'react';
import { useApp } from '../context/AppContext';

const Icon = ({ children }) => <svg viewBox="0 0 24 24">{children}</svg>;

/* Bottom tab bar. Customers and the farmer each see their own set of tabs. */
export default function BottomNav() {
  const { S, i18n: { t }, go, badge, fbadge } = useApp();
  const tab = S.role === 'farmer' ? S.ftab : S.tab;
  const cur = k => (k === tab ? 'page' : undefined);
  const hide = r => S.role !== r;
  return (
    <nav aria-label="App sections">
      <div className="in">
        <button type="button" hidden={hide('customer')} aria-current={cur('browse')} onClick={() => go('browse')}>
          <Icon><path d="M4 9h16l-1.5 10h-13z" /><path d="M8 9l4-5 4 5" /></Icon><span>{t('nav_browse')}</span>
        </button>
        <button type="button" hidden={hide('customer')} aria-current={cur('order')} onClick={() => go('order')}>
          <Icon><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M2 3h3l2.5 12h11.5l2-8H6.5" /></Icon><span>{t('nav_cart')}</span>
          <span className="badge" id="badge" hidden={!badge}>{badge}</span>
        </button>
        <button type="button" hidden={hide('customer')} aria-current={cur('open')} onClick={() => go('open')}>
          <Icon><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Icon><span>{t('nav_orders')}</span>
        </button>
        <button type="button" hidden={hide('customer')} aria-current={cur('pickup')} onClick={() => go('pickup')}>
          <Icon><path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></Icon><span>{t('nav_pickup')}</span>
        </button>
        <button type="button" hidden={hide('customer')} aria-current={cur('about')} onClick={() => go('about')}>
          <Icon><path d="M3 12l3-6 6-3 6 3 3 6" /><path d="M5 10.5V20h14v-9.5" /><path d="M9.5 20v-6h5v6M9.5 14l5 6M14.5 14l-5 6" /></Icon><span>{t('nav_about')}</span>
        </button>
        <button type="button" hidden={hide('farmer')} aria-current={cur('forders')} onClick={() => go('forders')}>
          <Icon><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></Icon>Orders<span className="badge" id="fbadge" hidden={!fbadge}>{fbadge}</span>
        </button>
        <button type="button" hidden={hide('farmer')} aria-current={cur('harvest')} onClick={() => go('harvest')}>
          <Icon><path d="M3 10h18l-2 10H5z" /><path d="M7 10c0-4 2-6 5-6s5 2 5 6" /></Icon>My harvest
        </button>
        <button type="button" hidden={hide('farmer')} aria-current={cur('post')} onClick={() => go('post')}>
          <Icon><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></Icon>Post harvest
        </button>
      </div>
    </nav>
  );
}
