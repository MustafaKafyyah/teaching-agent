export type Mood = 'happy' | 'thinking' | 'cheer' | 'oops'

/** The tutor: a small car whose windscreen is its face. */
export function Roadie({ mood = 'happy', size = 120 }: { mood?: Mood; size?: number }) {
  const eye = mood === 'cheer'
    ? <><path d="M46 45q6-8 12 0M70 45q6-8 12 0" fill="none" stroke="#14304a" strokeWidth="4" strokeLinecap="round" /></>
    : <>
        <ellipse cx={mood === 'thinking' ? 55 : 52} cy={mood === 'thinking' ? 39 : 42} rx="5" ry="6.5" fill="#14304a" />
        <ellipse cx={mood === 'thinking' ? 79 : 76} cy={mood === 'thinking' ? 39 : 42} rx="5" ry="6.5" fill="#14304a" />
        <circle cx={mood === 'thinking' ? 56.5 : 53.5} cy={mood === 'thinking' ? 36.5 : 39.5} r="1.8" fill="#fff" />
        <circle cx={mood === 'thinking' ? 80.5 : 77.5} cy={mood === 'thinking' ? 36.5 : 39.5} r="1.8" fill="#fff" />
      </>
  const mouth = {
    happy: 'M50 80q14 11 28 0',
    cheer: 'M48 77q16 20 32 0z',
    thinking: 'M56 82h14',
    oops: 'M52 85q12-9 24 0',
  }[mood]
  return (
    <svg className={`roadie roadie-${mood}`} width={size} height={size} viewBox="0 0 128 124" aria-hidden="true">
      <ellipse className="roadie-shadow" cx="64" cy="116" rx="46" ry="6" fill="#14304a" opacity=".16" />
      <g className="roadie-body">
        <rect x="18" y="92" width="22" height="24" rx="8" fill="#14304a" />
        <rect x="88" y="92" width="22" height="24" rx="8" fill="#14304a" />
        <path d="M33 22q3-10 14-10h34q11 0 14 10l9 32H24z" fill="#f4523b" />
        <path d="M40 27q2-6 8-6h32q6 0 8 6l7 27H33z" fill="#dff3ff" />
        <path d="M40 27q2-6 8-6h9L46 54H33z" fill="#fff" opacity=".6" />
        <rect x="12" y="52" width="104" height="50" rx="20" fill="#f4523b" />
        <path d="M12 82h104v0q0 20-20 20H32q-20 0-20-20z" fill="#d63d28" />
        <circle cx="29" cy="72" r="9" fill="#ffc21a" /><circle cx="29" cy="72" r="4.5" fill="#fff3c9" />
        <circle cx="99" cy="72" r="9" fill="#ffc21a" /><circle cx="99" cy="72" r="4.5" fill="#fff3c9" />
        <rect x="2" y="44" width="14" height="10" rx="5" fill="#d63d28" /><rect x="112" y="44" width="14" height="10" rx="5" fill="#d63d28" />
        {eye}
        <path d={mouth} fill={mood === 'cheer' ? '#7a1d12' : 'none'} stroke="#7a1d12" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}
