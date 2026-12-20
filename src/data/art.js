/* Drawings used for items that have no photo. Each returns SVG markup for a 200x140 box. */
const sh='<ellipse cx="100" cy="126" rx="72" ry="7" fill="#000" opacity=".13"/>';
export const A={
sausage:()=>sh+'<path d="M24 100 C40 50 80 40 100 70 C120 100 160 90 176 50" stroke="#a5523f" stroke-width="26" fill="none" stroke-linecap="round"/><path d="M24 100 C40 50 80 40 100 70 C120 100 160 90 176 50" stroke="#c97a62" stroke-width="12" fill="none" stroke-linecap="round" opacity=".7" transform="translate(-3 -5)"/><g stroke="#6e3326" stroke-width="3"><path d="M52 52 l10 18"/><path d="M100 60 l-10 18"/><path d="M144 78 l-6 -18"/></g>',
crate:()=>sh+'<path d="M40 70h120l-8 54H48z" fill="#b07a45"/><path d="M40 70h120v10H40z" fill="#8f5f32"/><path d="M60 86v30M80 86v30M100 86v30M120 86v30M140 86v30" stroke="#8f5f32" stroke-width="3"/><g fill="#4e9a5a"><circle cx="70" cy="62" r="16"/><circle cx="98" cy="56" r="18"/><circle cx="128" cy="62" r="16"/></g><circle cx="84" cy="66" r="9" fill="#e0245e"/><circle cx="114" cy="68" r="9" fill="#f28c28"/>'
};
