// HTML templates for the personalised agent report (2 x A4) and the overall event report.
// Pure functions: data in, HTML string out. Fonts and images are referenced by file:// URL (offline).
import { MISSION_BY_ID, MISSIONS } from '../games/missions.js';
import { agentSummary, rate } from '../games/stats.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T = {
  ar: {
    brand: 'مهمة المستحيل — العميل الصغير', brand2: 'MISSION IMPOSSIBLE — KIDS EDITION',
    reportTitle: 'تقرير العميل الصغير', agent: 'رقم العميل', nick: 'اسم اللاعب', date: 'تاريخ التقرير',
    tiles: ['مهمات خاضها', 'مهمات أنجزها', 'محاولات لم تكتمل', 'وقت النشاط'],
    tilesNote: ['مهمات مختلفة', 'مهمات مختلفة', 'من إجمالي المحاولات', 'مجموع المحاولات'],
    missions: 'نتائج المهمات', mission: 'المهمة', level: 'المستوى', tries: 'المحاولات', result: 'النتيجة', highlights: 'أبرز ما حققه',
    ok: 'أنجز المهمة', notyet: 'حاول — لم تكتمل هذه المرة', team: 'مهمة جماعية', skipped: 'مهمات تم تخطيها', none: 'لم تُسجَّل مهمات بعد.',
    areas: 'مجالات تدرّب عليها', encourage: 'شكرًا لك أيها العميل! كل محاولة هي خطوة للتعلّم، ومشاركتك الشجاعة في المهمات تستحق التقدير.',
    teamNote: 'نتيجة المهمة الجماعية مشتركة بين الفريق كله.', tries1: 'محاولة',
    footer: 'هذا التقرير يعرض نتائج الأنشطة التي لُعبت فعليًا فقط، وهو للتشجيع والاحتفاء بالمشاركة؛ ولا يقيس الذكاء أو القدرات أو المستقبل الدراسي.',
    certTitle: 'شهادة العميل السري الصغير', certSub: 'تُمنح هذه الشهادة إلى', certFor: 'تقديرًا لمشاركته في ركن «مهمة المستحيل — العميل الصغير» ضمن فعالية يوم الطفل العالمي',
    certAt: 'مركز حي المحمدية النموذجي — جدة', certSign: 'فريق مهمة المستحيل', level3: { easy: 'سهل', medium: 'متوسط', hard: 'صعب' },
    min: 'د', sec: 'ث',
  },
  en: {
    brand: 'MISSION IMPOSSIBLE — KIDS EDITION', brand2: 'مهمة المستحيل — العميل الصغير',
    reportTitle: 'Junior Secret Agent Report', agent: 'Agent ID', nick: 'Player name', date: 'Report date',
    tiles: ['Missions played', 'Missions completed', 'Unsuccessful attempts', 'Activity time'],
    tilesNote: ['different missions', 'different missions', 'out of all attempts', 'all attempts together'],
    missions: 'Mission results', mission: 'Mission', level: 'Level', tries: 'Attempts', result: 'Result', highlights: 'Highlights',
    ok: 'Mission completed', notyet: 'Tried — not completed this time', team: 'Team mission', skipped: 'Skipped missions', none: 'No missions recorded yet.',
    areas: 'Areas practised', encourage: 'Thank you, agent! Every attempt is a step in learning, and your brave participation deserves recognition.',
    teamNote: 'A team mission result is shared by the whole team.', tries1: 'attempt',
    footer: 'This report shows only activities that were actually played. It celebrates participation and is not a measure of intelligence, ability or academic potential.',
    certTitle: 'Junior Secret Agent Certificate', certSub: 'This certificate is awarded to', certFor: "for taking part in Mission Impossible — Kids Edition at the World Children's Day event",
    certAt: 'Al-Muhammadiyah Model Neighborhood Center — Jeddah', certSign: 'Mission Impossible team', level3: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
    min: 'm', sec: 's',
  },
};
const AREAS = {
  reverse: { ar: 'المرونة الذهنية وضبط الاندفاع', en: 'flexible thinking and self-control' },
  glitch: { ar: 'التركيز والانتباه', en: 'focus and attention' },
  secret: { ar: 'فكّ الشيفرات واكتشاف الأنماط', en: 'decoding and spotting patterns' },
  detective: { ar: 'الملاحظة والوعي بالذكاء الاصطناعي', en: 'observation and AI awareness' },
  memory: { ar: 'الذاكرة البصرية', en: 'visual memory' },
  robot: { ar: 'التفكير المتسلسل والبرمجة', en: 'step-by-step thinking and coding' },
  tower: { ar: 'الصبر والبناء والتوازن', en: 'patience, building and balance' },
  dual: { ar: 'التعاون والتواصل مع الشريك', en: 'teamwork and communication' },
  engineer: { ar: 'حل المشكلات بطريقة إبداعية', en: 'creative problem solving' },
  sound: { ar: 'الاستماع والاستنتاج', en: 'listening and deduction' },
};
export const mmss = (ms, lang) => {
  const s = Math.round((ms || 0) / 1000), t = T[lang];
  return s >= 60 ? `${Math.floor(s / 60)} ${t.min} ${s % 60} ${t.sec}` : `${s} ${t.sec}`;
};
// One human sentence per mission from the recorded stats of the best attempt (only what was recorded).
export function highlight(m, lang) {
  const a = m.best, s = a.stats || {}, ar = lang === 'ar';
  const n = (v) => (v == null ? null : v);
  const parts = [];
  switch (m.mission_id) {
    case 'reverse': if (n(s.correct) != null) { parts.push(ar ? `${s.correct} إجابة صحيحة من ${s.total}` : `${s.correct} of ${s.total} correct`); break; } parts.push(ar ? `وصل إلى المخرج بعد ${mmss(a.duration_ms, lang)}` : `Reached the exit in ${mmss(a.duration_ms, lang)}`); if (n(s.walls) != null) parts.push(ar ? `اصطدم بالجدران ${s.walls} مرة` : `${s.walls} wall bumps`); break;
    case 'glitch': if (n(s.correct) != null) parts.push(ar ? `${s.correct} إجابة صحيحة من ${s.total}` : `${s.correct} of ${s.total} correct`); break;
    case 'secret': parts.push(ar ? 'فتح الخزنة السرية' : 'Opened the secret safe'); if (n(s.hints)) parts.push(ar ? `استخدم ${s.hints} تلميح` : `${s.hints} hint(s) used`); break;
    case 'detective': if (n(s.correct) != null) parts.push(ar ? `اكتشف ${s.correct} من ${s.total} أخطاء` : `Spotted ${s.correct} of ${s.total} mistakes`); break;
    case 'memory': if (n(s.correct) != null) parts.push(ar ? `${s.correct} إجابة صحيحة من ${s.total}` : `${s.correct} of ${s.total} correct`); break;
    case 'robot': if (n(s.levelsSolved) != null) parts.push(ar ? `حلّ ${s.levelsSolved} مستويات` : `Solved ${s.levelsSolved} level(s)`); if (n(s.commands) != null) parts.push(ar ? `${s.commands} أمرًا` : `${s.commands} commands`); break;
    case 'tower': parts.push(ar ? 'بنى البرج بتأكيد المتطوع' : 'Built the tower, confirmed by a volunteer'); break;
    case 'engineer': if (n(s.objects) != null) parts.push(ar ? `جسر حمل ${s.objects} أجسام` : `Bridge held ${s.objects} object(s)`); break;
    case 'sound': if (n(s.correct) != null) parts.push(ar ? `خمّن ${s.correct} من ${s.total} أصوات` : `Guessed ${s.correct} of ${s.total} sounds`); break;
    case 'dual': parts.push(ar ? `قطع ${Math.round((s.progress || 0) * 100)}% من المسار مع شريكه` : `Covered ${Math.round((s.progress || 0) * 100)}% of the course with a partner`); if (n(s.avoided) != null) parts.push(ar ? `تفادى ${s.avoided} عائقًا` : `${s.avoided} obstacles avoided`); break;
    default: break;
  }
  return parts.join(ar ? '، ' : ', ');
}

const CSS = (fonts) => `
@font-face{font-family:"BalooAr";font-weight:700;src:url("${fonts}/BalooBhaijaan2-Bold.ttf")}
@font-face{font-family:"BalooAr";font-weight:800;src:url("${fonts}/BalooBhaijaan2-ExtraBold.ttf")}
@font-face{font-family:"BalooEn";font-weight:700;src:url("${fonts}/Baloo2-Bold.ttf")}
@font-face{font-family:"BalooEn";font-weight:800;src:url("${fonts}/Baloo2-ExtraBold.ttf")}
@font-face{font-family:"PlexAr";font-weight:400;src:url("${fonts}/IBMPlexSansArabic-Regular.ttf")}
@font-face{font-family:"PlexAr";font-weight:500;src:url("${fonts}/IBMPlexSansArabic-Medium.ttf")}
@font-face{font-family:"PlexAr";font-weight:700;src:url("${fonts}/IBMPlexSansArabic-Bold.ttf")}
@font-face{font-family:"Jakarta";font-weight:400;src:url("${fonts}/PlusJakartaSans-Regular.ttf")}
@font-face{font-family:"Jakarta";font-weight:500;src:url("${fonts}/PlusJakartaSans-Medium.ttf")}
@font-face{font-family:"Jakarta";font-weight:700;src:url("${fonts}/PlusJakartaSans-Bold.ttf")}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
:root{--navy:#142539;--blue:#2563EB;--yellow:#FACC15;--orange:#F97316;--green:#22C55E;--paper:#F8FAFC;--n60:#55657B;--n20:#C8D1DD;--n05:#EEF2F7;--gs:#DEF7E7;--gi:#15803D;--os:#FEE9DA;--oi:#9A3412}
html[lang=ar]{--disp:"BalooAr","BalooEn",sans-serif;--body:"PlexAr","Jakarta",sans-serif}
html[lang=en]{--disp:"BalooEn","BalooAr",sans-serif;--body:"Jakarta","PlexAr",sans-serif}
body{font-family:var(--body);color:var(--navy);background:#fff;font-size:10pt;line-height:1.55}
.page{width:210mm;height:297mm;position:relative;overflow:hidden;page-break-after:always;background:var(--paper)}
.page:last-child{page-break-after:auto}
.band{background:var(--navy);color:#fff;padding:11mm 14mm 9mm;display:flex;align-items:center;gap:7mm;border-bottom:2.2mm solid var(--yellow)}
.band img{width:22mm;height:22mm}
.band h1{font-family:var(--disp);font-size:22pt;line-height:1.15;font-weight:800}
.band .sub{font-size:9.5pt;opacity:.92;margin-top:1.5mm}
.band .brand2{font-family:var(--disp);font-size:9pt;color:var(--yellow);letter-spacing:.02em;margin-bottom:1mm}
.wrap{padding:8mm 14mm 0}
.agent{display:flex;justify-content:space-between;align-items:center;gap:6mm;background:#fff;border:.4mm solid var(--n20);border-radius:4mm;padding:5mm 6mm}
.agent .id{font-family:var(--disp);font-size:26pt;font-weight:800;line-height:1;direction:ltr;unicode-bidi:isolate}
.agent .lbl{font-size:8.5pt;color:var(--n60)}
.agent .nick{font-family:var(--disp);font-size:14pt;font-weight:700;overflow-wrap:anywhere;max-width:70mm}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:3.5mm;margin-top:5mm}
.tile{background:#fff;border:.4mm solid var(--n20);border-radius:3.5mm;padding:3.5mm 3.5mm 3mm}
.tile .v{font-family:var(--disp);font-size:22pt;font-weight:800;line-height:1.05}
.tile .l{font-size:9pt;font-weight:700;margin-top:1mm}.tile .n{font-size:7.5pt;color:var(--n60)}
h2{font-family:var(--disp);font-size:13pt;font-weight:800;margin:6mm 0 2.5mm}
table{width:100%;border-collapse:separate;border-spacing:0 1.8mm}
th{font-size:8pt;color:var(--n60);font-weight:500;text-align:start;padding:0 3mm}
td{background:#fff;padding:2.6mm 3mm;vertical-align:middle;font-size:9pt;border-top:.3mm solid var(--n20);border-bottom:.3mm solid var(--n20)}
td:first-child{border-inline-start:.3mm solid var(--n20);border-start-start-radius:3mm;border-end-start-radius:3mm}
td:last-child{border-inline-end:.3mm solid var(--n20);border-start-end-radius:3mm;border-end-end-radius:3mm}
.mn{display:flex;align-items:center;gap:2.5mm;font-weight:700;font-size:10pt}
.dot{width:5mm;height:5mm;border-radius:50%;flex:none}
.chip{display:inline-block;border-radius:5mm;padding:.6mm 2.6mm;font-weight:700;font-size:8.5pt}
.chip.ok{background:var(--gs);color:var(--gi)}.chip.no{background:var(--os);color:var(--oi)}
.tag{display:inline-block;background:var(--n05);border-radius:2mm;padding:.2mm 1.8mm;font-size:7.5pt;margin-inline-start:1.5mm;color:var(--n60)}
.hl{color:var(--n60);font-size:8.5pt}
.areas{display:flex;flex-wrap:wrap;gap:2mm}.areas span{background:var(--n05);border-radius:5mm;padding:1mm 3.2mm;font-size:8.5pt}
.enc{margin-top:6mm;background:var(--yellow);border-radius:4mm;padding:4.5mm 6mm;font-family:var(--disp);font-size:12pt;font-weight:700;line-height:1.45}
.foot{position:absolute;inset-inline:14mm;bottom:8mm;font-size:7.5pt;color:var(--n60);border-top:.3mm solid var(--n20);padding-top:2mm}
/* the agent report may need more than one page when many missions were played: never clip, let it flow */
.page.flow{height:296mm;min-height:0;overflow:visible;display:flex;flex-direction:column}
.page.flow{page-break-after:auto;break-after:auto}.page.flow + .page{break-before:page}
.page.flow .wrap{flex:1}
.page.flow .foot{position:static;margin:8mm 14mm 8mm;flex:none}
tr{break-inside:avoid}thead{display:table-header-group}.enc,.areas{break-inside:avoid}
.dense .wrap{padding-top:4mm}.dense td{padding:.5mm 3mm}.dense .foot{margin:1mm 14mm 0;padding-bottom:3mm}.dense .tile .n{display:none}.dense .tile{padding:2mm 4mm}.dense .areas{gap:1.2mm}.dense .areas span{padding:.5mm 3mm}.dense .band{padding:6mm 14mm 5mm}.dense .tiles{margin-top:3.5mm}.dense .enc{line-height:1.3;font-size:11pt}.dense .hl{line-height:1.3}.dense .tile .l,.dense .tile .n{margin-top:.3mm}.dense h2{margin:3.5mm 0 1.5mm}.dense .enc{margin-top:3.5mm;padding:3mm 5mm}
.dense .tile .v{font-size:18pt}.dense .tiles{margin-bottom:0}.dense .agent{padding:3mm 5mm}.dense .band{padding:7mm 14mm 6mm}
.tight .band img{width:15mm;height:15mm}.tight .band{padding:4mm 14mm 3.5mm}.tight .agent{padding:2mm 5mm}.tight .tile .v{font-size:15pt}.tight .tile{padding:1.4mm 4mm}.tight .chip{padding:.3mm 2.4mm}.tight .hl{font-size:8pt}.tight h2{margin:2.5mm 0 1mm}.tight .wrap{padding-top:3mm}
.cert p{text-wrap:balance}
.empty{background:#fff;border:.4mm dashed var(--n20);border-radius:3mm;padding:6mm;text-align:center;color:var(--n60)}
.cert{padding:12mm;height:100%}
.cert .frame{height:100%;border:2mm solid var(--navy);outline:1.2mm solid var(--yellow);outline-offset:-4.5mm;border-radius:5mm;background:#fff;text-align:center;padding:16mm 14mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5mm}
.cert img{width:38mm;height:38mm}
.cert h1{font-family:var(--disp);font-size:30pt;font-weight:800;line-height:1.15}
.cert .who{font-family:var(--disp);font-size:34pt;font-weight:800;color:var(--blue);direction:ltr;unicode-bidi:isolate}
.cert .nk{font-family:var(--disp);font-size:16pt;overflow-wrap:anywhere;max-width:130mm}
.cert p{font-size:12pt;max-width:140mm}
.cert .sig{margin-top:8mm;display:flex;gap:30mm;font-size:10pt;color:var(--n60)}
.cert .sig div{border-top:.4mm solid var(--navy);padding-top:2mm;min-width:48mm}
`;

function dateText(lang, ts) {
  return new Date(ts).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
export function agentReportHtml({ lang, agent, attempts, base, now = Date.now(), event }) {
  const t = T[lang], dir = lang === 'ar' ? 'rtl' : 'ltr';
  const sum = agentSummary(attempts.filter((a) => MISSION_BY_ID[a.mission_id]));   // games removed from the booth are left out
  const fonts = `${base}/assets/fonts`, mark = `${base}/assets/images/logo_wheel_mark.svg`;
  const rows = sum.missions
    .sort((a, b) => MISSION_BY_ID[a.mission_id].n - MISSION_BY_ID[b.mission_id].n)
    .map((m) => {
      const mi = MISSION_BY_ID[m.mission_id];
      return `<tr><td><div class="mn"><span class="dot" style="background:${mi.color}"></span>${esc(mi[lang])}${m.team ? `<span class="tag">${t.team}</span>` : ''}</div></td>
      <td>${t.level3[m.difficulty] || ''}</td><td>${m.attempts}</td>
      <td><span class="chip ${m.success ? 'ok' : 'no'}">${m.success ? '✓ ' + t.ok : t.notyet}</span><div class="hl">${esc(highlight(m, lang))}</div></td></tr>`;
    }).join('');
  const areas = [...new Set(sum.missions.map((m) => AREAS[m.mission_id][lang]))].map((a) => `<span>${esc(a)}</span>`).join('');
  const hasTeam = sum.missions.some((m) => m.team);
  const skippedNames = sum.skipped.map((id) => MISSION_BY_ID[id][lang]).join(lang === 'ar' ? '، ' : ', ');
  const nick = agent.nickname ? esc(agent.nickname) : '';
  const evName = event ? event[`event_name_${lang}`] : '';
  const org = event ? event[`organizer_${lang}`] : '';
  const tile = (i, v) => `<div class="tile"><div class="v">${v}</div><div class="l">${t.tiles[i]}</div><div class="n">${t.tilesNote[i]}</div></div>`;
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(agent.id)}</title><style>${CSS(fonts)}</style></head><body>
<section class="page flow${sum.missions.length > 6 ? ' dense' : ''}${sum.missions.length > 9 ? ' tight' : ''}">
 <div class="band"><img src="${mark}" alt=""><div><div class="brand2">${t.brand2}</div><h1>${t.reportTitle}</h1><div class="sub">${esc(evName)} · ${esc(org)}</div></div></div>
 <div class="wrap">
  <div class="agent"><div><div class="lbl">${t.agent}</div><div class="id">${esc(agent.id)}</div></div>
   ${nick ? `<div><div class="lbl">${t.nick}</div><div class="nick">${nick}</div></div>` : ''}
   <div><div class="lbl">${t.date}</div><div style="font-weight:700">${dateText(lang, now)}</div></div></div>
  <div class="tiles">${tile(0, sum.attemptedUnique)}${tile(1, sum.successfulUnique)}${tile(2, sum.failedAttempts)}${tile(3, sum.totalMs ? mmss(sum.totalMs, lang) : '0 ' + t.sec)}</div>
  <h2>${t.missions}</h2>
  ${rows ? `<table><thead><tr><th>${t.mission}</th><th>${t.level}</th><th>${t.tries}</th><th>${t.result} · ${t.highlights}</th></tr></thead><tbody>${rows}</tbody></table>` : `<div class="empty">${t.none}</div>`}
  ${skippedNames ? `<p class="hl" style="margin-top:2mm">${t.skipped}: ${esc(skippedNames)}</p>` : ''}
  ${hasTeam ? `<p class="hl" style="margin-top:2mm">${t.teamNote}</p>` : ''}
  ${areas ? `<h2>${t.areas}</h2><div class="areas">${areas}</div>` : ''}
  <div class="enc">${t.encourage}</div>
 </div>
 <div class="foot">${t.footer}</div>
</section>
<section class="page"><div class="cert"><div class="frame">
 <img src="${mark}" alt=""><h1>${t.certTitle}</h1><p>${t.certSub}</p>
 <div class="who">${esc(agent.id)}</div>${nick ? `<div class="nk">${nick}</div>` : ''}
 <p>${t.certFor}<br><b>${dateText(lang, event?.event_ts || now)}</b></p><p>${t.certAt}</p>
 <div class="sig"><div>${t.certSign}</div><div>${dateText(lang, now)}</div></div>
</div></div></section></body></html>`;
}

// ---------- overall event report (staff-facing, bilingual labels, English/Arabic by lang)
export function eventReportHtml({ lang, stats, base, now = Date.now(), event, test }) {
  const ar = lang === 'ar', dir = ar ? 'rtl' : 'ltr';
  const L = ar
    ? { title: 'التقرير العام للفعالية', t: ['المشاركون', 'جلسات مكتملة', 'محاولات مسجلة', 'محاولات ناجحة'], rate: 'نسبة النجاح', rateNote: 'ناجحة ÷ (ناجحة + غير ناجحة). التخطي والإلغاء والأعطال التقنية لا تُحسب.', per: 'حسب المهمة', pass: 'ناجحة', fail: 'غير ناجحة', skipped: 'تم تخطيها', avg: 'متوسط وقت النشاط للمشارك', dual: 'التحكم المزدوج', email: 'البريد الإلكتروني', rep: 'تقارير تم إنشاؤها', acc: 'قبلها مزوّد البريد', fl: 'فشلت أو غير مؤكدة', test: 'بيانات تجريبية — ليست من الفعالية الحقيقية', mission: 'المهمة', none: '—' }
    : { title: 'Overall Event Report', t: ['Participants', 'Completed sessions', 'Recorded attempts', 'Successful attempts'], rate: 'Success rate', rateNote: 'passed ÷ (passed + failed). Skipped, cancelled and technical interruptions are not counted.', per: 'By mission', pass: 'Passed', fail: 'Unsuccessful', skipped: 'Skipped', avg: 'Average activity time per participant', dual: 'Dual Control', email: 'E-mail', rep: 'Reports generated', acc: 'Accepted by provider', fl: 'Failed or uncertain', test: 'TEST DATA — not from the real event', mission: 'Mission', none: '—' };
  const pm = MISSIONS.map((m) => {
    const x = stats.perMission[m.id] || { pass: 0, fail: 0 }; const r = rate(x.pass, x.fail);
    return `<tr><td><div class="mn"><span class="dot" style="background:${m.color}"></span>${esc(m[lang])}</div></td><td>${x.pass}</td><td>${x.fail}</td><td>${r == null ? L.none : Math.round(r * 100) + '%'}</td></tr>`;
  }).join('');
  const tile = (l, v) => `<div class="tile"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const r = stats.successRate;
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><style>${CSS(`${base}/assets/fonts`)}</style></head><body><section class="page">
 <div class="band"><img src="${base}/assets/images/logo_wheel_mark.svg" alt=""><div><div class="brand2">${T[lang].brand2}</div><h1>${L.title}</h1><div class="sub">${esc(event[`event_name_${lang}`])} · ${esc(event[`organizer_${lang}`])} · ${dateText(lang, now)}</div></div></div>
 <div class="wrap">${test ? `<div class="enc" style="margin:0 0 4mm;background:var(--os);color:var(--oi)">${L.test}</div>` : ''}
 <div class="tiles">${tile(L.t[0], stats.participants)}${tile(L.t[1], stats.completedSessions)}${tile(L.t[2], stats.totalAttempts)}${tile(L.t[3], stats.passedAttempts)}</div>
 <div class="tiles" style="grid-template-columns:repeat(3,1fr)">${tile(L.rate, r == null ? L.none : Math.round(r * 100) + '%')}${tile(L.avg, stats.avgActivityMs == null ? L.none : mmss(stats.avgActivityMs, lang))}${tile(L.skipped, stats.skipped)}</div>
 <p class="hl" style="margin-top:2mm">${L.rateNote}</p>
 <h2>${L.per}</h2><table><thead><tr><th>${L.mission}</th><th>${L.pass}</th><th>${L.fail}</th><th>${L.rate}</th></tr></thead><tbody>${pm}</tbody></table>
 <h2>${L.dual}</h2><p>${stats.dual.attempts} · ${L.pass}: ${stats.dual.passed} · ${L.fail}: ${stats.dual.failed}</p>
 <h2>${L.email}</h2><p>${L.rep}: ${stats.reports} · ${L.acc}: ${stats.emailAccepted} · ${L.fl}: ${stats.emailFailed}</p>
 </div><div class="foot">${T[lang].footer}</div></section></body></html>`;
}
