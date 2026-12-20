import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { asset } from '../lib/util';

/* The address to show for a stored photo. Sample photos and photos picked in this browser can be shown as they are;
   photos uploaded to S3 ("product-photos/...") need a temporary link, which the cloud backend provides. */
export function useSrc(src) {
  const { resolveUrl } = useApp();
  const remote = !!src && /^product-photos\//.test(src) && !!resolveUrl;
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!remote) return undefined;
    let live = true;
    resolveUrl(src).then(u => { if (live) setUrl(u); }, () => {});
    return () => { live = false; };
  }, [remote, resolveUrl, src]);
  if (!src) return '';
  return remote ? url : asset(src);
}

/* <img> for a stored photo. Shows nothing until the link is ready. */
export default function Photo({ src, alt }) {
  const url = useSrc(src);
  return url ? <img src={url} alt={alt} loading="lazy" /> : <span role="img" aria-label={alt} style={{ display: 'block', width: '100%', height: '100%' }} />;
}
