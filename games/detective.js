import { shuffle } from './rng.js';
// AI Detective. Every answer was checked by eye against the actual image (see QA/QUALITY_ASSURANCE.md).
// hotspot: [cx, cy, radius] in percent of the (square) image.
export const DETECTIVE_ITEMS = [
  { id: 'bicycle', file: 'ai01_bicycle.jpg', hotspot: [47, 66, 19],
    title: { ar: 'الدراجة', en: 'The bicycle' },
    answer: { ar: 'لها ثلاث دوّاسات', en: 'It has three pedals' },
    why: { ar: 'للدراجة الحقيقية دوّاستان، واحدة في كل جانب.', en: 'A real bicycle has two pedals, one on each side.' },
    hint: { ar: 'انظر إلى الدوّاسات.', en: 'Look at the pedals.' },
    wrong: [
      { ar: 'ليس لها عجلات', en: 'It has no wheels' },
      { ar: 'لها ثلاث عجلات', en: 'It has three wheels' },
      { ar: 'ليس لها مقعد', en: 'It has no seat' },
    ] },
  { id: 'cat', file: 'ai02_cat.jpg', hotspot: [50, 80, 28],
    title: { ar: 'القطة', en: 'The cat' },
    answer: { ar: 'لها خمس أرجل', en: 'It has five legs' },
    why: { ar: 'للقطط أربع أرجل.', en: 'Cats have four legs.' },
    hint: { ar: 'عُدّ الأرجل.', en: 'Count the legs.' },
    wrong: [
      { ar: 'لها ثلاثة آذان', en: 'It has three ears' },
      { ar: 'لها ذيلان', en: 'It has two tails' },
      { ar: 'ليس لها عينان', en: 'It has no eyes' },
    ] },
  { id: 'clock', file: 'ai03_clock.jpg', hotspot: [50, 13, 12],
    title: { ar: 'الساعة', en: 'The clock' },
    answer: { ar: 'الرقم في الأعلى 13', en: 'The top number is 13' },
    why: { ar: 'الساعة تنتهي عند الرقم 12.', en: 'A clock only goes up to 12.' },
    hint: { ar: 'اقرأ الأرقام حول الساعة.', en: 'Read the numbers around the clock.' },
    wrong: [
      { ar: 'ليس لها عقارب', en: 'It has no hands' },
      { ar: 'لونها أخضر', en: 'It is green' },
      { ar: 'ليس فيها أرقام', en: 'It has no numbers' },
    ] },
  { id: 'chair', file: 'ai04_chair.jpg', hotspot: [35, 80, 30],
    title: { ar: 'الكرسي', en: 'The chair' },
    answer: { ar: 'له خمس أرجل', en: 'It has five legs' },
    why: { ar: 'الكرسي العادي مثله له أربع أرجل.', en: 'A normal chair like this has four legs.' },
    hint: { ar: 'عُدّ أرجل الكرسي.', en: 'Count the chair legs.' },
    wrong: [
      { ar: 'ليس له ظهر', en: 'It has no back' },
      { ar: 'له رِجل واحدة', en: 'It has only one leg' },
      { ar: 'الطاولة تطفو في الهواء', en: 'The table is floating' },
    ] },
  { id: 'shadows', file: 'ai05_shadows.jpg', hotspot: [58, 80, 36],
    title: { ar: 'الظلال', en: 'The shadows' },
    answer: { ar: 'الظلان باتجاهين متعاكسين', en: 'The shadows point opposite ways' },
    why: { ar: 'الشمس واحدة، فيجب أن تتجه كل الظلال بعيدًا عنها.', en: 'There is one sun, so all shadows should point away from it.' },
    hint: { ar: 'أين الشمس؟ وإلى أين تتجه الظلال؟', en: 'Where is the sun? Where do the shadows go?' },
    wrong: [
      { ar: 'الشجرة بلا أوراق', en: 'The tree has no leaves' },
      { ar: 'الكرة مربعة', en: 'The ball is square' },
      { ar: 'السماء خضراء', en: 'The sky is green' },
    ] },
  { id: 'camel', file: 'ai06_camel.jpg', hotspot: [60, 28, 24],
    title: { ar: 'الجمل', en: 'The camel' },
    answer: { ar: 'له ثلاثة أسنمة', en: 'It has three humps' },
    why: { ar: 'الجمل العربي له سنام واحد.', en: 'An Arabian camel has one hump.' },
    hint: { ar: 'انظر إلى ظهر الجمل.', en: "Look at the camel's back." },
    wrong: [
      { ar: 'له ست أرجل', en: 'It has six legs' },
      { ar: 'ليس له ذيل', en: 'It has no tail' },
      { ar: 'له رأسان', en: 'It has two heads' },
    ] },
];
export const DETECTIVE_CONFIG = { easy: { rounds: 3, pass: 2 }, medium: { rounds: 4, pass: 3 }, hard: { rounds: 5, pass: 4 } };
export function makeDetectiveRounds(level, rnd = Math.random) {
  return shuffle(DETECTIVE_ITEMS, rnd).slice(0, DETECTIVE_CONFIG[level].rounds).map((it) => ({
    id: it.id,
    options: shuffle([{ ...it.answer, correct: true }, ...it.wrong.map((w) => ({ ...w, correct: false }))], rnd),
  }));
}
export const inHotspot = (item, px, py) => {
  const [cx, cy, r] = item.hotspot;
  return Math.hypot(px - cx, py - cy) <= r;
};
