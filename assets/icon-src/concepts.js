// Each concept: background colour + foreground shapes in a 1024 canvas (content inside the central ~620px safe circle)
const C = {
  a: { name: 'Росток на монете', bg: '#2F6652', fg: `
    <circle cx="512" cy="512" r="292" fill="#EEF1EC"/>
    <circle cx="512" cy="512" r="292" fill="none" stroke="#C79A2E" stroke-width="22"/>
    <path d="M512 690 V500" stroke="#2F6652" stroke-width="40" stroke-linecap="round" fill="none"/>
    <path d="M512 560 C 400 560 340 480 340 380 C 440 380 512 440 512 560 Z" fill="#2F6652"/>
    <path d="M512 510 C 512 400 580 330 690 330 C 690 440 620 510 512 510 Z" fill="#2E7558"/>`,
    mono: `<path fill-rule="evenodd" d="M512 220 a292 292 0 1 1 0 584 a292 292 0 1 1 0 -584 Z M492 690 a20 20 0 0 0 40 0 V560 C512 440 440 380 340 380 C340 480 400 560 492 560 Z M532 510 C620 510 690 440 690 330 C580 330 532 400 532 470 Z" fill="#fff"/>` },
  b: { name: 'Приход и расход', bg: '#EEF1EC', fg: `
    <g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="84">
      <path d="M392 700 V330 M292 430 L392 330 L492 430" stroke="#2E7558"/>
      <path d="M632 324 V694 M532 594 L632 694 L732 594" stroke="#A3475B"/>
    </g>`,
    mono: `<g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="84"><path d="M392 700 V330 M292 430 L392 330 L492 430"/><path d="M632 324 V694 M532 594 L632 694 L732 594"/></g>` },
  c: { name: 'Кошелёк', bg: '#2F6652', fg: `
    <rect x="330" y="300" width="330" height="200" rx="34" fill="#C79A2E" transform="rotate(-10 495 400)"/>
    <rect x="262" y="380" width="500" height="330" rx="70" fill="#EEF1EC"/>
    <rect x="600" y="480" width="200" height="130" rx="50" fill="#DCE8E0"/>
    <circle cx="668" cy="545" r="26" fill="#2F6652"/>`,
    mono: `<g fill="#fff"><rect x="330" y="300" width="330" height="200" rx="34" transform="rotate(-10 495 400)" opacity=".6"/><path fill-rule="evenodd" d="M332 380 H692 a70 70 0 0 1 70 70 V480 H650 a50 50 0 0 0 -50 50 V560 a50 50 0 0 0 50 50 H762 V640 a70 70 0 0 1 -70 70 H332 a70 70 0 0 1 -70 -70 V450 a70 70 0 0 1 70 -70 Z"/><circle cx="668" cy="545" r="26"/></g>` },
};
module.exports = C;
