// Original flat illustrations (SVG, viewBox 0 0 100 100). Navy outline, brand palette.
const S = 'stroke="#142539" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"';
const svg = (inner, cls = '') => `<svg class="art ${cls}" viewBox="0 0 100 100" aria-hidden="true">${inner}</svg>`;
export const ART = {
  ball: svg(`<circle cx="50" cy="50" r="36" fill="#F97316" ${S}/><path d="M16 42c20 8 48 8 68 0M16 60c20-8 48-8 68 0M50 14c-14 18-14 54 0 72" fill="none" ${S}/>`),
  book: svg(`<rect x="20" y="16" width="62" height="70" rx="6" fill="#2563EB" ${S}/><rect x="28" y="16" width="6" height="70" fill="#1D4ED8" ${S}/><rect x="42" y="30" width="30" height="18" rx="3" fill="#FACC15" ${S}/><path d="M42 60h30M42 70h20" ${S} fill="none"/>`),
  car: svg(`<path d="M10 62v-12l12-4 10-14h30l12 14 14 4v12z" fill="#EF4444" ${S}/><path d="M36 34h14v12H27zM54 34h8l9 12H54z" fill="#BFE3FF" ${S}/><circle cx="30" cy="64" r="10" fill="#142539"/><circle cx="72" cy="64" r="10" fill="#142539"/><circle cx="30" cy="64" r="4" fill="#E2E8F0"/><circle cx="72" cy="64" r="4" fill="#E2E8F0"/>`),
  cup: svg(`<path d="M24 20h52l-8 66H32z" fill="#EC4899" ${S}/><path d="M27 38h46" ${S} fill="none"/><ellipse cx="50" cy="20" rx="26" ry="5" fill="#F9A8D4" ${S}/>`),
  apple: svg(`<path d="M50 30c-12-10-34-4-34 22 0 20 14 36 24 36 6 0 6-3 10-3s4 3 10 3c10 0 24-16 24-36 0-26-22-32-34-22z" fill="#DC2626" ${S}/><path d="M50 30c0-8 2-14 8-18" ${S} fill="none"/><path d="M56 22c8-8 18-6 20-4-2 8-12 12-20 4z" fill="#22C55E" ${S}/>`),
  rocket: svg(`<path d="M50 8c16 12 20 36 14 58H36C30 44 34 20 50 8z" fill="#F8FAFC" ${S}/><circle cx="50" cy="38" r="8" fill="#2563EB" ${S}/><path d="M36 54L22 70l14-2zM64 54l14 16-14-2z" fill="#EF4444" ${S}/><path d="M42 70c0 12 8 22 8 22s8-10 8-22z" fill="#FACC15" ${S}/>`),
  fish: svg(`<path d="M12 50c14-22 44-28 62-8l14-12v40L74 58C56 78 26 72 12 50z" fill="#0EA5E9" ${S}/><circle cx="32" cy="46" r="4.5" fill="#142539"/><path d="M48 36c6 8 6 18 0 28" ${S} fill="none"/>`),
  key: svg(`<circle cx="30" cy="50" r="18" fill="#FACC15" ${S}/><circle cx="30" cy="50" r="6" fill="#F8FAFC" ${S}/><path d="M46 50h40M72 50v14M84 50v10" fill="none" ${S}/>`),
  keys: svg(`<circle cx="30" cy="30" r="14" fill="none" ${S}/><g transform="rotate(35 30 30)"><path d="M30 42v42M30 70h10M30 80h8" fill="none" ${S}/><circle cx="30" cy="42" r="6" fill="#FACC15" ${S}/></g><g transform="rotate(-20 30 30)"><path d="M30 42v42M30 72h-10" fill="none" ${S}/><circle cx="30" cy="42" r="6" fill="#94A3B8" ${S}/></g>`),
  cap: svg(`<path d="M16 60c0-24 16-36 36-36s32 12 32 36z" fill="#16A34A" ${S}/><path d="M16 60h74c0 8-30 10-48 6-12-2-26-2-26-6z" fill="#15803D" ${S}/><circle cx="52" cy="24" r="4" fill="#FACC15" ${S}/>`),
  banana: svg(`<path d="M22 28c4 34 28 52 62 44-2 10-30 18-50 4C14 62 12 40 22 28z" fill="#FACC15" ${S}/><path d="M22 28l6-8" ${S} fill="none"/>`),
  umbrella: svg(`<path d="M10 52C14 28 32 14 50 14s36 14 40 38c-8-8-14-8-20 0-6-8-14-8-20 0-6-8-14-8-20 0-6-8-12-8-20 0z" fill="#7C3AED" ${S}/><path d="M50 52v26c0 8 14 8 14-2" fill="none" ${S}/>`),
  star: svg(`<path d="M50 10l12 26 28 4-20 20 5 28-25-14-25 14 5-28L10 40l28-4z" fill="#FACC15" ${S}/>`),
  pencil: svg(`<g transform="rotate(45 50 50)"><rect x="40" y="6" width="20" height="70" rx="3" fill="#FACC15" ${S}/><path d="M40 76l10 20 10-20z" fill="#FDE68A" ${S}/><path d="M46 90h8l-4 8z" fill="#142539"/><rect x="40" y="6" width="20" height="12" rx="3" fill="#F472B6" ${S}/></g>`),
  zipper: svg(`<rect x="34" y="8" width="32" height="84" rx="6" fill="#E2E8F0" ${S}/><path d="M50 12v76" stroke="#142539" stroke-width="5" stroke-dasharray="5 5" fill="none"/><rect x="40" y="38" width="20" height="16" rx="4" fill="#F97316" ${S}/><rect x="45" y="54" width="10" height="18" rx="4" fill="#FDBA74" ${S}/>`),
  paper: svg(`<path d="M22 20l22-8 14 8 22-4 6 32-10 14 6 24-26 4-14-10-22 4z" fill="#F8FAFC" ${S}/><path d="M44 12l-4 28 18 10M58 20l-4 30M30 58l22-8M64 76l-12-26" fill="none" stroke="#94A3B8" stroke-width="2.2"/>`),
  // cipher shapes
  circle: svg(`<circle cx="50" cy="50" r="34" fill="#2563EB" ${S}/>`),
  triangle: svg(`<path d="M50 14l38 68H12z" fill="#DC2626" ${S}/>`),
  square: svg(`<rect x="18" y="18" width="64" height="64" rx="6" fill="#16A34A" ${S}/>`),
  heart: svg(`<path d="M50 84C14 58 10 34 28 24c10-5 20 0 22 10 2-10 12-15 22-10 18 10 14 34-22 60z" fill="#EC4899" ${S}/>`),
  diamond: svg(`<path d="M50 10l34 40-34 40-34-40z" fill="#06B6D4" ${S}/>`),
  moon: svg(`<path d="M66 12C40 14 22 34 24 58c2 22 22 34 44 30C46 82 38 56 50 36c4-8 10-16 16-24z" fill="#FACC15" ${S}/>`),
  cloud: svg(`<path d="M28 74c-14 0-20-18-8-26-2-16 18-24 28-12 8-10 28-4 26 14 12 2 14 24-4 24z" fill="#94A3B8" ${S}/>`),
  eye: svg(`<path d="M8 50c14-22 70-22 84 0-14 22-70 22-84 0z" fill="#F8FAFC" ${S}/><circle cx="50" cy="50" r="13" fill="#7C3AED" ${S}/><circle cx="50" cy="50" r="5" fill="#142539"/>`),
  bulb: svg(`<path d="M50 10c-18 0-28 14-26 28 2 12 10 16 12 26h28c2-10 10-14 12-26 2-14-8-28-26-28z" fill="#FACC15" ${S}/><path d="M38 72h24M40 82h20" fill="none" ${S}/>`),
  flag: svg(`<path d="M24 90V12" fill="none" ${S}/><path d="M24 14h56l-12 18 12 18H24z" fill="#F97316" ${S}/>`),
  lock: svg(`<rect x="20" y="42" width="60" height="46" rx="8" fill="#FACC15" ${S}/><path d="M32 42V30c0-12 36-12 36 0v12" fill="none" ${S}/><circle cx="50" cy="62" r="6" fill="#142539"/><path d="M50 66v10" ${S} fill="none"/>`),
  robot: svg(`<rect x="22" y="30" width="56" height="48" rx="10" fill="#94A3B8" ${S}/><path d="M50 30V16" ${S} fill="none"/><circle cx="50" cy="12" r="5" fill="#EF4444" ${S}/><circle cx="38" cy="52" r="7" fill="#F8FAFC" ${S}/><circle cx="62" cy="52" r="7" fill="#F8FAFC" ${S}/><circle cx="38" cy="52" r="3" fill="#142539"/><circle cx="62" cy="52" r="3" fill="#142539"/><path d="M38 68h24" ${S} fill="none"/><path d="M14 48v14M86 48v14" ${S} fill="none"/>`),
  magnifier: svg(`<circle cx="42" cy="42" r="26" fill="#BFE3FF" ${S}/><path d="M62 62l26 26" stroke="#142539" stroke-width="9" stroke-linecap="round"/><path d="M30 34c4-6 10-8 16-8" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`),
  // characters
  agent: svg(`<circle cx="50" cy="52" r="30" fill="#FCD9B6" ${S}/><path d="M18 46c2-22 16-32 32-32s30 10 32 32c-12-8-52-8-64 0z" fill="#142539" ${S}/><rect x="22" y="44" width="56" height="16" rx="8" fill="#142539"/><rect x="26" y="47" width="20" height="10" rx="5" fill="#60A5FA"/><rect x="54" y="47" width="20" height="10" rx="5" fill="#60A5FA"/><path d="M40 72c6 6 14 6 20 0" fill="none" ${S}/><path d="M30 86l20 8 20-8" fill="#2563EB" ${S}/>`),
};
export const art = (name) => ART[name] || '';
export const SHAPE_NAMES = ['circle', 'triangle', 'square', 'star', 'heart', 'diamond', 'moon', 'cloud', 'rocket', 'key', 'eye', 'bulb', 'flag', 'lock', 'robot', 'magnifier'];
export const STAR_SHAPE = (fill, cls = '') => svg(`<path d="M50 10l12 26 28 4-20 20 5 28-25-14-25 14 5-28L10 40l28-4z" fill="${fill}" ${S}/>`, cls);
export const colorShape = (shape, fill, cls = '') => {
  const d = {
    triangle: `<path d="M50 14l38 68H12z" fill="${fill}" ${S}/>`,
    circle: `<circle cx="50" cy="50" r="34" fill="${fill}" ${S}/>`,
    square: `<rect x="18" y="18" width="64" height="64" rx="6" fill="${fill}" ${S}/>`,
    star: `<path d="M50 10l12 26 28 4-20 20 5 28-25-14-25 14 5-28L10 40l28-4z" fill="${fill}" ${S}/>`,
  }[shape];
  return svg(d, cls);
};
