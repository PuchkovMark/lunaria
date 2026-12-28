import type { ReactNode } from 'react'

export function Crest() {
  return (
    <svg className="crest" viewBox="0 0 350 80" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="crest-gold" x2="0" y2="1">
          <stop stopColor="#fff0b8" />
          <stop offset=".45" stopColor="#f1c986" />
          <stop offset="1" stopColor="#b97842" />
        </linearGradient>
        <linearGradient id="thread" gradientUnits="userSpaceOnUse" x1="0" x2="115">
          <stop stopColor="#d19a56" stopOpacity="0" />
          <stop offset="1" stopColor="#f3cf91" />
        </linearGradient>
        <g id="wing">
          <path d="M0 44 H115" stroke="url(#thread)" />
          <path d="m55 44 5-2.6 5 2.6-5 2.6Zm48 0 5-2.6 5 2.6-5 2.6Z" fill="#eac283" />
          <path
            d="M85 44c18 0 25-17 45-4-12-8-15 7-5 6 7-1 4-11-4-16 17 4 13 23 30 25"
            stroke="#e4b871"
            strokeWidth=".95"
          />
          <path d="M104 39q9-14 19-6-11-3-19 6m26 10q-11 5-16 0 8 10 16 0" fill="#e7b975" />
          <path
            d="M175 44C164 31 147 36 131 23c4 24 22 45 40 30l4 7"
            stroke="url(#crest-gold)"
            strokeWidth="1.6"
          />
          <path d="M175 45c-7-12-23-3-41-18 6 24 23 35 36 24l5 7" fill="url(#crest-gold)" />
          <path d="M170 48q-9-10-22-6 9 12 22 6" fill="#190f21" />
          <path
            d="M175 41c-12-21-18-15-19-11-1 4 5 6 6 3 2-4-7-6-12-5s-11-2-13-5M175 46c-9-12-30-5-42-21m42 31c-6-10-19 14-34-11"
            stroke="#f8d697"
          />
          <path d="M154 30q-7-2-10-11 5 0 10 11m18 6q-10-5-8-17 2 10 8 17" fill="#e4b46c" />
          <circle cx="139" cy="18" r="1.4" fill="#edc487" />
          <circle cx="98" cy="36" r="1" fill="#edc487" />
        </g>
      </defs>
      <use href="#wing" />
      <use href="#wing" transform="translate(350 0) scale(-1 1)" />
      <path
        d="M175 0c1.6 13 2.2 15 8 17-6 2-7 6-8 18-1-12-2-16-8-18 6-2 7-4 8-17Zm0 33 4 9-4 9-4-9Z"
        fill="#ffe4a1"
      />
      <path d="m175 59 3 6-3 8-3-8Z" fill="#e8b972" />
      <path d="m175 38 2 4-2 5-2-5Z" fill="#811a30" />
    </svg>
  )
}

export function Star() {
  return (
    <svg className="star" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0c1.3 9.7 2.3 10.7 12 12-9.7 1.3-10.7 2.3-12 12C10.7 14.3 9.7 13.3 0 12 9.7 10.7 10.7 9.7 12 0Z" />
    </svg>
  )
}

export function MainAction({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="main-action" onClick={onClick}>
      <svg
        className="frame"
        viewBox="0 0 360 72"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ruby" x2="0" y2="1">
            <stop stopColor="#bd475a" />
            <stop offset=".19" stopColor="#ac2c46" />
            <stop offset=".78" stopColor="#821731" />
            <stop offset="1" stopColor="#5a0d21" />
          </linearGradient>
          <linearGradient id="rim" x2=".15" y2="1">
            <stop stopColor="#fff3be" />
            <stop offset=".5" stopColor="#c28742" />
            <stop offset=".88" stopColor="#ffe9ab" />
            <stop offset="1" stopColor="#bd8242" />
          </linearGradient>
          <g id="edge" stroke="url(#rim)">
            <path d="m1 36 7-7 7 7-7 7Z" fill="#3b1023" />
            <path d="m5 36 3-4 3 4-3 4Z" fill="#ffdb8e" />
            <path d="M16 36c14-5 4-21 26-25-15 4-8 15-17 19m-9 6c14 5 4 21 26 25-15-4-8-15-17-19" />
            <path d="m24 36 10-3 11 3-11 3Z" fill="#efb76d" stroke="none" />
          </g>
        </defs>
        <path
          d="M35 2h290c21 0 17 24 28 34-11 10-7 34-28 34H35C14 70 18 46 7 36 18 26 14 2 35 2Z"
          fill="url(#ruby)"
          stroke="url(#rim)"
          strokeWidth="2"
        />
        <path
          d="M39 6h282c19 0 15 22 26 30-11 8-7 30-26 30H39C20 66 24 44 13 36 24 28 20 6 39 6Z"
          stroke="#f7c07b"
          strokeOpacity=".75"
        />
        <use href="#edge" />
        <use href="#edge" transform="translate(360 0) scale(-1 1)" />
      </svg>
      <span>{children}</span>
    </button>
  )
}
