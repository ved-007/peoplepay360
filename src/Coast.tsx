import { memo } from 'react'

// Layered vector print. A repeatable landscape keeps sign-in and payroll visually connected.
export const Coast = memo(function Coast() {
  let seed = 105
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function ridge(points: number[][], fill: string, rough: number, end = 740) {
    const line: string[] = []
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1],
        [a, b] = points[i]
      for (let j = x; j < a; j += 4)
        line.push(j + ',' + (y + ((b - y) * (j - x)) / (a - x) + rand() * rough).toFixed(1))
    }
    return <polygon fill={fill} points={line.join(' ') + ' 810,' + end + ' -10,' + end} />
  }
  function trees(x: number, y: number, w: number, h: number, n: number, color: string, slope = 0) {
    return Array.from({ length: n }, (_, i) => {
      const l = rand(),
        height = (0.18 + rand() * 0.85) * h
      return (
        <use
          key={i}
          href="#fir"
          transform={
            'translate(' +
            (x + l * w) +
            ' ' +
            (y + l * slope + rand() * 8) +
            ') scale(' +
            height / 105 +
            ')'
          }
          fill={color}
        />
      )
    })
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 800 1040"
      preserveAspectRatio="xMidYMid slice"
      className="coast"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#8ccac7" />
          <stop offset=".34" stopColor="#e5e5c9" />
          <stop offset=".53" stopColor="#ffc18e" />
          <stop offset=".68" stopColor="#ff926b" />
        </linearGradient>
        <linearGradient id="sea" x2=".15" y2="1">
          <stop stopColor="#ffcf9d" />
          <stop offset=".3" stopColor="#99cbb4" />
          <stop offset="1" stopColor="#147676" />
        </linearGradient>
        <linearGradient id="cliff" x2="0.2" y2="1">
          <stop stopColor="#308980" />
          <stop offset="1" stopColor="#10525a" />
        </linearGradient>
        <linearGradient id="clouds">
          <stop stopColor="#ffeed0" stopOpacity="0" />
          <stop offset="1" stopColor="#ffeed0" />
        </linearGradient>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="#fff9db" />
          <stop offset="1" stopColor="#ffdf99" />
        </linearGradient>
        <filter id="texture">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".65"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <path
          id="fir"
          d="M-2 0v-12l-19 3 6-6-12 2 14-13-10 2 12-12-9 1 9-11-6 2 10-14-7 2 8-11-5 2 8-17-3 1 6-24 7 27-3-1 7 15-5-1 10 12-8-2 11 14-9-3 11 13-9-1 12 13-9-1 12 10-13-1 6 5-18-4V0z"
        />
        <path id="bird" d="M0 1Q9-2 16 6Q23 0 31 3Q21 4 16 10Q9 2 0 1" fill="#164e51" />
      </defs>
      <path fill="url(#sky)" d="M0 0h800v1040H0z" />
      <circle cx="331" cy="392" r="107" fill="url(#sun)" />
      <g fill="url(#clouds)" opacity=".72">
        <path d="M-50 235 Q50 206 110 228Q180 228 215 247L404 263 128 258 195 267H-50z" />
        <path
          d="M740 152Q667 123 601 157Q555 146 510 176L310 198 732 187 540 176 889 170z"
          transform="translate(100 8)"
        />
        <path d="M-50 367L208 344 302 352 210 357 330 363zM650 323L442 337 616 339 406 347 816 346V318z" />
      </g>
      <use href="#bird" transform="translate(246 240) rotate(-9) scale(.9)" />
      <use href="#bird" transform="translate(304 221) rotate(12) scale(.55)" />
      <use href="#bird" transform="translate(198 271) rotate(-14) scale(.54)" />
      {ridge(
        [
          [-10, 492],
          [172, 451],
          [222, 477],
          [301, 448],
          [344, 467],
          [428, 396],
          [470, 411],
          [555, 350],
          [632, 403],
          [715, 348],
          [810, 390],
        ],
        '#e8a279',
        4,
      )}
      <path
        fill="#ffe0ae"
        d="M380 437l48-41 42 15 85-61 40 31-36-15-24 23 3-14-45 40 4-12-39 25-28-21z"
      />
      {ridge(
        [
          [-10, 415],
          [65, 390],
          [122, 425],
          [173, 448],
          [217, 489],
          [285, 467],
          [340, 490],
          [453, 468],
          [528, 415],
          [611, 440],
          [669, 394],
          [810, 300],
        ],
        '#acaaa0',
        6,
      )}
      {ridge(
        [
          [-10, 370],
          [83, 430],
          [170, 470],
          [231, 521],
          [317, 540],
          [381, 508],
          [470, 498],
          [552, 449],
          [620, 474],
          [712, 415],
          [810, 401],
        ],
        '#73a4a0',
        6,
      )}
      {ridge(
        [
          [-10, 455],
          [90, 477],
          [184, 526],
          [240, 549],
          [340, 572],
          [446, 537],
          [513, 506],
          [601, 522],
          [730, 452],
          [810, 415],
        ],
        '#488c8b',
        6,
      )}
      <path d="M0 605h800v435H0z" fill="url(#sea)" />
      {Array.from({ length: 200 }, (_, i) => {
        const y = rand() * 420
        return (
          <rect
            key={i}
            x={rand() * 800}
            y={607 + y}
            width={12 + rand() * 138}
            height={1 + rand() * 2.4}
            opacity={rand() * 0.47}
            fill={i % 2 ? '#ffedbb' : '#348d8a'}
          />
        )
      })}
      {Array.from({ length: 94 }, (_, i) => {
        const y = rand() * 367
        return (
          <rect
            key={i}
            x={308 + (rand() - 0.5) * (130 + y * 0.6)}
            y={606 + y}
            height={1 + rand() * 4}
            rx="3"
            width={rand() * 81}
            fill="#fff2c0"
            opacity={0.18 + rand() * 0.7}
          />
        )
      })}
      {ridge(
        [
          [-10, 425],
          [67, 491],
          [124, 512],
          [156, 555],
          [286, 599],
          [312, 612],
          [810, 618],
        ],
        'url(#cliff)',
        5,
        618,
      )}
      {trees(0, 456, 197, 62, 130, '#236d69', 126)}
      <path fill="#17575a" d="M0 527L105 572 166 624 238 645 0 651z" />
      {trees(0, 544, 163, 84, 94, '#17575a', 89)}
      <path fill="#286c66" d="M389 622l140-44 98-10 106-68 72-9v188H644l-76-22 28-15z" />
      {trees(531, 602, 280, 97, 210, '#276a64', -102)}
      <path fill="#0c494c" d="M800 551l-74 32-45 9-71 50-93 10-38 26-64 18 161 6 176-4 48 29z" />
      {trees(641, 636, 162, 129, 75, '#0d4949', -64)}
      <path fill="#487f64" d="M451 682l49-56 53-7 68 4 75 29 79 36z" />
      <path fill="#123f46" d="M418 697l55-32 70-16 66 6 21 18 51-10 90 29-20 25-87-6z" />
      <path fill="#f7a366" d="M438 686l61-60 55-9 63 5-98 16-31 27 25-8-25 22-8-4z" />
      <g transform="translate(556 496)">
        <path d="M-21 127L-11 20H12L24 127z" fill="#fff2ca" />
        <path d="M4 21H13L24 127H8z" fill="#d47958" />
        <path d="M-15 48h31l3 25h-36z" fill="#e76840" />
        <path
          d="M-6 126v-18a6 6 0 0 1 12 0v18M-2 83h5v10h-5zM-19 16h38v6h-38zM-12 15V-7H12v22z"
          fill="#163f45"
        />
        <path d="M-8 12V-4H7v16z" fill="#ffdc85" />
        <path d="M-17-6L0-20 17-6z" fill="#b54126" />
        <path d="M0-16v-13" stroke="#143f40" strokeWidth="2" />
        <path d="M-20 15V7h40v9M-24 17h48" stroke="#143f40" strokeWidth="2" fill="none" />
        <path d="M22 126V99l16-15 16 15v27z" fill="#fff3cf" />
        <path d="M54 99h37v27H54z" fill="#d88159" />
        <path d="M18 100l20-19h37l20 19H54L38 86 24 100z" fill="#a8412c" />
        <path d="M34 126v-17h8v17m22-18h7v8h-7zm15 0h6v8h-6z" fill="#143f40" />
      </g>
      <g transform="translate(369 752)">
        <path d="M-38-5h80L29 6h-53zM2-98h2V0H2z" fill="#154346" />
        <path d="M0-95V-12H-32Q-11-53 0-95" fill="#fff5d9" />
        <path d="M7-74L35-12H7z" fill="#ffaf6e" />
        <path d="M-35 14h63l-13 4h-37zM-21 23h48l-33 3z" fill="#175c62" opacity=".44" />
      </g>
      <path d="M0 771l165 31 91 69 108 57 208 71 70 41H0z" fill="#11494a" />
      {trees(-23, 848, 320, 215, 95, '#10494a', 75)}
      {trees(-40, 981, 388, 175, 140, '#0b383e', 24)}
      <path fill="#082e35" d="M0 889l331 131 122 20H0zM800 734l-161 78-88 121-118 107h367z" />
      {trees(503, 1018, 312, 276, 132, '#0b4243', -216)}
      {trees(576, 1075, 237, 362, 45, '#062f36', -109)}
      <use href="#fir" fill="#072f35" transform="translate(63 990) scale(3.85)" />
      <path
        d="M0 0h800v1040H0z"
        opacity=".135"
        filter="url(#texture)"
        style={{ mixBlendMode: 'multiply' }}
      />
    </svg>
  )
})
