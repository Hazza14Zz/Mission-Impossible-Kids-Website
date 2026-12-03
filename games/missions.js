// The seven missions at the booth (Tower, Mini Engineer and Sound Detective were removed on 3 Dec 2026). kind: digital | physical | hybrid. team: needs two agents.
export const MISSIONS = [
  { id: 'reverse',   n: 1,  kind: 'digital',  color: '#2563EB', icon: 'mirror',    ar: 'العقل المعكوس',          en: 'Reverse Brain' },
  { id: 'glitch',    n: 2,  kind: 'digital',  color: '#F97316', icon: 'glitch',    ar: 'خدعة الألوان',           en: 'Brain Glitch' },
  { id: 'secret',    n: 3,  kind: 'digital',  color: '#7C3AED', icon: 'lock',      ar: 'العميل السري',           en: 'Secret Agent' },
  { id: 'detective', n: 4,  kind: 'digital',  color: '#0E9F9E', icon: 'detective', ar: 'محقق الذكاء الاصطناعي',  en: 'AI Detective' },
  { id: 'memory',    n: 5,  kind: 'digital',  color: '#22A559', icon: 'memory',    ar: 'الذاكرة الخارقة',        en: 'Super Memory' },
  { id: 'robot',     n: 6,  kind: 'digital',  color: '#E11D48', icon: 'robot',     ar: 'برمج الروبوت',           en: 'Program the Robot' },
  { id: 'dual',      n: 7,  kind: 'digital',  color: '#EA580C', icon: 'bolt',      ar: 'التحكم المزدوج',         en: 'Dual Control', team: true },
];
export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
export const DIFFICULTIES = ['easy', 'medium', 'hard'];
