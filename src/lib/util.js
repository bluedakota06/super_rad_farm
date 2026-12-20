/* Date and money helpers (shared with the server) plus two browser-only helpers. */
export * from '../shared/util';

/* Product photos are "images/x.jpg" (bundled sample photos in /public), "product-photos/x.jpg" (uploaded to S3,
   resolved by Pic) or data: URLs (photos uploaded in demo mode). */
export const asset = src => (/^(data:|https?:|\/)/.test(src) ? src : `${process.env.PUBLIC_URL || ''}/${src}`);

/* Shrinks an uploaded photo to 640x448 so it is small enough to store and quick to load. */
export function shrink(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const w = 640, h = 448, c = document.createElement('canvas');
        c.width = w; c.height = h;
        const s = Math.max(w / im.width, h / im.height), dw = im.width * s, dh = im.height * s;
        c.getContext('2d').drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
        res(c.toDataURL('image/jpeg', 0.72));
      };
      im.onerror = rej;
      im.src = r.result;
    };
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}
