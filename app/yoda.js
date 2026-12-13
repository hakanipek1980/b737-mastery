// Modular Mascot Layer — Master Yoda ('yoda') for closed/classroom training use.
// Cleanly structured so it can switch to 'owl' if ever opened publicly.
export const MASCOT_MODE = 'yoda';

const YODA_QUOTES = {
  lobby: [
    'Choose your airframe and ATA chapter, Padawan. Begin your training, we shall.',
    'NG or MAX, strong in both systems a true technician must be.',
    'Knowledge of the schematic, stronger than guesswork on the ramp it is.',
    'Small steps each day, mastery of the 737 brings.'
  ],
  correct: [
    'Strong with this system, you are!',
    'Impressive. Verify the manual still, you must — yet sharp your mind is.',
    'A true 737 Knight in the making!',
    'Clean troubleshooting logic. Proceed, you may.'
  ],
  reinforced: [
    'Learned from your miss, you have! Reinforced in memory, this concept now is.',
    'Turned a snag into mastery, you did. Proud, Master Yoda is!',
    'Twice tested, now solid. Strong, your recall grows.'
  ],
  wrong: [
    'Patience, Padawan. Read the "Why" closely — a sibling test soon returns.',
    'Do not fear a missed card. Failure, the greatest teacher in the hangar is.',
    'Queued a similar question, I have. Master this concept before the shift ends, you will.'
  ],
  study: [
    'Think before you flip. Active recall builds the Force!',
    'Explain the system out loud to yourself — then flip to check.'
  ],
  completeHigh: [
    'Outstanding precision! Ready for the next ATA chapter, you are.',
    'Master-level discipline. Few snags could hide from you today.'
  ],
  completeMid: [
    'Good progress, Padawan. Review your weak concepts and stronger you will return.',
    'Steady climb. One more focused pass will lock these systems in.'
  ],
  completeLow: [
    'A tough system this is, hmm? Switch to Study Flashcards first, then challenge again!',
    'Every Master Engineer started right here. Retry your weak concepts now.'
  ]
};

export function getMascotQuote(category) {
  const list = YODA_QUOTES[category] || YODA_QUOTES.lobby;
  return list[Math.floor(Math.random() * list.length)];
}

let svgUid = 0;

export function renderMascotSVG(mood = 'idle', size = 92) {
  const uid = `y${++svgUid}`;
  const isHappy = mood === 'happy' || mood === 'master';
  const isCoach = mood === 'wrong' || mood === 'coach';
  const wrapMood = isHappy ? 'mood-happy' : isCoach ? 'mood-coach' : 'mood-idle';

  // Expressive brow & mouth variations per mood
  const leftBrow = isCoach
    ? 'M49 52 Q59 44 68 51'
    : isHappy
      ? 'M49 50 Q59 45 69 50'
      : 'M49 52 Q59 48 69 52';
  const rightBrow = isCoach
    ? 'M91 53 Q101 50 111 54'
    : isHappy
      ? 'M91 50 Q101 45 111 50'
      : 'M91 52 Q101 48 111 52';

  const mouth = isHappy
    ? `<path d="M64 83 Q80 96 96 83" fill="none" stroke="#2d4c23" stroke-width="3.2" stroke-linecap="round"/>
       <path d="M69 85 Q80 91 91 85" fill="#2d4c23" opacity="0.22"/>`
    : isCoach
      ? `<path d="M68 86 Q80 82 92 86" fill="none" stroke="#2d4c23" stroke-width="3" stroke-linecap="round"/>`
      : `<path d="M66 84 Q80 92 94 84" fill="none" stroke="#2d4c23" stroke-width="3" stroke-linecap="round"/>`;

  const saberLayer = isHappy ? `
    <g class="yoda-saber">
      <line x1="138" y1="114" x2="147" y2="34" stroke="#4ade80" stroke-width="9" stroke-linecap="round" opacity="0.28"/>
      <line x1="138" y1="114" x2="147" y2="34" stroke="#4ade80" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="138" y1="114" x2="147" y2="34" stroke="#f0fdf4" stroke-width="1.8" stroke-linecap="round"/>
      <g transform="rotate(6.5 138 116)">
        <rect x="134.5" y="112" width="7" height="17" rx="2" fill="#94a3b8" stroke="#334155" stroke-width="1"/>
        <rect x="135.5" y="116" width="5" height="3" fill="#0f172a"/>
        <rect x="135.5" y="122" width="5" height="3" fill="#0f172a"/>
      </g>
    </g>
  ` : '';

  return `
  <div class="yoda-avatar-wrap ${wrapMood}" style="width:${size}px;height:${size}px;">
    <svg class="yoda-svg" width="${size - 6}" height="${size - 6}" viewBox="0 0 160 160" aria-label="Master Yoda">
      <defs>
        <radialGradient id="${uid}_bg" cx="50%" cy="42%" r="58%">
          <stop offset="0%" stop-color="#19323c"/>
          <stop offset="65%" stop-color="#101d31"/>
          <stop offset="100%" stop-color="#09111f"/>
        </radialGradient>
        <radialGradient id="${uid}_skin" cx="46%" cy="34%" r="65%">
          <stop offset="0%" stop-color="#a6cf74"/>
          <stop offset="55%" stop-color="#76a856"/>
          <stop offset="100%" stop-color="#456e34"/>
        </radialGradient>
        <linearGradient id="${uid}_earL" x1="100%" y1="40%" x2="0%" y2="55%">
          <stop offset="0%" stop-color="#6fa354"/>
          <stop offset="65%" stop-color="#7eb05c"/>
          <stop offset="100%" stop-color="#5a8a41"/>
        </linearGradient>
        <linearGradient id="${uid}_earR" x1="0%" y1="40%" x2="100%" y2="55%">
          <stop offset="0%" stop-color="#6fa354"/>
          <stop offset="65%" stop-color="#7eb05c"/>
          <stop offset="100%" stop-color="#5a8a41"/>
        </linearGradient>
        <linearGradient id="${uid}_innerEar" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#b8cf8e"/>
          <stop offset="100%" stop-color="#879e65"/>
        </linearGradient>
        <linearGradient id="${uid}_robe" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#8a6542"/>
          <stop offset="50%" stop-color="#68492e"/>
          <stop offset="100%" stop-color="#452f1c"/>
        </linearGradient>
        <linearGradient id="${uid}_tunic" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#efe3c8"/>
          <stop offset="100%" stop-color="#c9b48c"/>
        </linearGradient>
        <radialGradient id="${uid}_iris" cx="42%" cy="38%" r="58%">
          <stop offset="0%" stop-color="#f59e0b"/>
          <stop offset="55%" stop-color="#9a5315"/>
          <stop offset="100%" stop-color="#3b1d07"/>
        </radialGradient>
        <clipPath id="${uid}_clip">
          <circle cx="80" cy="80" r="78"/>
        </clipPath>
      </defs>

      <g clip-path="url(#${uid}_clip)">
        <!-- Deep circular hangar-night backdrop -->
        <circle cx="80" cy="80" r="80" fill="url(#${uid}_bg)"/>
        <!-- Soft Force emerald rim behind head -->
        <circle cx="80" cy="70" r="46" fill="#4ade80" opacity="${isHappy ? '0.18' : '0.10'}"/>

        <!-- Layered Jedi Robe & Crossed Tunic (clean technician-friendly, no pilot gear) -->
        <path d="M18 162 C22 126 38 108 58 103 L102 103 C122 108 138 126 142 162 Z" fill="url(#${uid}_robe)"/>
        <!-- Outer robe shoulder folds -->
        <path d="M36 112 C48 122 58 140 60 162 L24 162 C26 138 30 122 36 112 Z" fill="#523721" opacity="0.55"/>
        <path d="M124 112 C112 122 102 140 100 162 L136 162 C134 138 130 122 124 112 Z" fill="#523721" opacity="0.55"/>
        <!-- Inner cream/sand Jedi tunic crossed V -->
        <path d="M53 102 L80 144 L107 102 L97 99 L80 125 L63 99 Z" fill="url(#${uid}_tunic)"/>
        <path d="M58 106 L80 142 L68 162 L52 162 Z" fill="#dfd0ae" opacity="0.9"/>
        <path d="M102 106 L80 142 L92 162 L108 162 Z" fill="#cbb68d" opacity="0.9"/>
        <!-- High collar lapels -->
        <path d="M46 104 C52 94 60 92 67 99 L79 124 L62 118 Z" fill="#7c5938" stroke="#452f1c" stroke-width="1.2"/>
        <path d="M114 104 C108 94 100 92 93 99 L81 124 L98 118 Z" fill="#7c5938" stroke="#452f1c" stroke-width="1.2"/>

        <!-- Neck shadow -->
        <ellipse cx="80" cy="100" rx="18" ry="10" fill="#3f6530"/>

        <!-- Iconic Long Pointed Horizontal Ears -->
        <g class="yoda-ear-left" style="transform-origin:42px 66px;">
          <path d="M46 58 C30 53 14 55 3 62 C12 73 25 79 44 77 Z" fill="url(#${uid}_earL)" stroke="#3b5e2d" stroke-width="1.4" stroke-linejoin="round"/>
          <!-- Upper ear cartilage ridge -->
          <path d="M44 61 C30 58 17 59 8 63" fill="none" stroke="#b6dc84" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>
          <!-- Inner ear recess -->
          <path d="M43 66 C31 64 20 65 12 66 C20 72 30 74 42 73 Z" fill="url(#${uid}_innerEar)" opacity="0.78"/>
        </g>
        <g class="yoda-ear-right" style="transform-origin:118px 66px;">
          <path d="M114 58 C130 53 146 55 157 62 C148 73 135 79 116 77 Z" fill="url(#${uid}_earR)" stroke="#3b5e2d" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M116 61 C130 58 143 59 152 63" fill="none" stroke="#b6dc84" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>
          <path d="M117 66 C129 64 140 65 148 66 C140 72 130 74 118 73 Z" fill="url(#${uid}_innerEar)" opacity="0.78"/>
        </g>

        <!-- Sculpted Yoda Head (broad cheeks, tapered wise chin, smooth dome) -->
        <path d="M80 28
                 C103 28 117 42 119 60
                 C121 74 115 86 105 93
                 C96 99 88 103 80 103
                 C72 103 64 99 55 93
                 C45 86 39 74 41 60
                 C43 42 57 28 80 28 Z"
              fill="url(#${uid}_skin)" stroke="#3b5e2d" stroke-width="1.5"/>

        <!-- Subtle cheek highlights & jaw contour -->
        <ellipse cx="55" cy="76" rx="9" ry="5.5" fill="#b7de87" opacity="0.32"/>
        <ellipse cx="105" cy="76" rx="9" ry="5.5" fill="#b7de87" opacity="0.32"/>
        <path d="M68 96 Q80 101 92 96" fill="none" stroke="#3c602e" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/>

        <!-- Gentle forehead expression line (kept youthful/clean per style) -->
        <path d="M64 43 Q80 39 96 43" fill="none" stroke="#4c7839" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>

        <!-- Signature Wispy White/Silver Hair Tufts -->
        <g fill="none" stroke="#e5e7eb" stroke-linecap="round" opacity="0.9">
          <path d="M44 52 C38 45 37 38 43 35" stroke-width="2.4"/>
          <path d="M47 47 C43 40 45 33 50 32" stroke-width="1.7"/>
          <path d="M116 52 C122 45 123 38 117 35" stroke-width="2.4"/>
          <path d="M113 47 C117 40 115 33 110 32" stroke-width="1.7"/>
          <path d="M72 29 C74 23 79 22 82 27" stroke-width="1.6" opacity="0.75"/>
          <path d="M84 28 C87 23 91 24 91 29" stroke-width="1.4" opacity="0.65"/>
        </g>

        <!-- Expressive Brows -->
        <path d="${leftBrow}" fill="none" stroke="#365928" stroke-width="3.2" stroke-linecap="round"/>
        <path d="${rightBrow}" fill="none" stroke="#365928" stroke-width="3.2" stroke-linecap="round"/>

        <!-- Large Soulful Amber Eyes (with gentle blink animation) -->
        <g class="yoda-eyes-blink">
          <!-- Left Eye -->
          <path d="M49 63 Q60 53 71 63 Q60 72 49 63 Z" fill="#fefce8" stroke="#365928" stroke-width="1.4"/>
          <circle cx="61" cy="63" r="6.8" fill="url(#${uid}_iris)"/>
          <circle cx="61" cy="63" r="3.4" fill="#0f172a"/>
          <circle cx="63.2" cy="60.6" r="2.1" fill="#ffffff"/>
          <circle cx="58.4" cy="65.2" r="0.9" fill="#ffffff" opacity="0.75"/>
          <!-- Upper eyelid hood -->
          <path d="M48 62 Q60 52 72 62" fill="none" stroke="#4d7a3a" stroke-width="2.4" stroke-linecap="round"/>

          <!-- Right Eye -->
          <path d="M89 63 Q100 53 111 63 Q100 72 89 63 Z" fill="#fefce8" stroke="#365928" stroke-width="1.4"/>
          <circle cx="99" cy="63" r="6.8" fill="url(#${uid}_iris)"/>
          <circle cx="99" cy="63" r="3.4" fill="#0f172a"/>
          <circle cx="101.2" cy="60.6" r="2.1" fill="#ffffff"/>
          <circle cx="96.4" cy="65.2" r="0.9" fill="#ffffff" opacity="0.75"/>
          <path d="M88 62 Q100 52 112 62" fill="none" stroke="#4d7a3a" stroke-width="2.4" stroke-linecap="round"/>
        </g>

        <!-- Small Distinctive Yoda Nose -->
        <path d="M75 73 Q80 68 85 73 Q80 78 75 73 Z" fill="#5d8c43"/>
        <path d="M76 74 Q80 77 84 74" fill="none" stroke="#365928" stroke-width="1.4" stroke-linecap="round"/>
        <circle cx="77.2" cy="73.5" r="1.1" fill="#365928" opacity="0.65"/>
        <circle cx="82.8" cy="73.5" r="1.1" fill="#365928" opacity="0.65"/>

        <!-- Smile / Coaching Mouth -->
        ${mouth}

        <!-- Optional glowing green lightsaber on correct/master -->
        ${saberLayer}
      </g>
    </svg>
  </div>`;
}
