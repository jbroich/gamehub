const filled = { fill: "currentColor", stroke: "none" } as const;

const symbols = {
  pad: (
    <path d="M7 6h10q4 0 5 11 0 5-5-1l-1-1H8l-1 1q-5 6-5 1Q3 6 7 6Zm1 3v4m-2-2h4m6-1h.1m2 2h.1" />
  ),
  arena: (
    <path d="M3 3l4 1 12 13-2 2L4 7zM14 20l6-6m-2 4 3 3M5 17l5-5m3-3 5-5 3-1-1 4-5 5M3 21l4-4m-3-3 6 6" />
  ),
  trophy: (
    <path d="M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v6m-5 0h10" />
  ),
  award: <path d="M8 14l-2 8 6-3 6 3-2-8M19 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0" />,
  wrench: (
    <path d="M21 5a6 6 0 0 1-7.5 7.5L6 20a2 2 0 0 1-3-3l7.5-7.5A6 6 0 0 1 18 2l-4 4 4 3z" />
  ),
  streak: <path d="M13 2q6 6 6 12a7 7 0 0 1-14 0q0-4 4-7l1 5q4-4 3-10Z" />,
  star: <path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z" />,
  compass: (
    <path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 8l-2.5 5.5L8 16l2.5-5.5z" />
  ),
  target: (
    <path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0M12 12h.01" />
  ),
  globe: (
    <path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18" />
  ),
  lock: <path d="M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3" />,
  shuffle: (
    <path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-4m4-5q2-3 4-3h3m-3-3 3 3-3 3" />
  ),
  cube: <path d="M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10" />,
  plus: <path d="M12 4v16M4 12h16" />,
  check: <path d="m4 12 5 5L20 6" />,
  up: <path d="M12 20V4m-7 7 7-7 7 7" />,
  hand: (
    <path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11m0-6.5v-1a1.5 1.5 0 0 1 3 0V11m0-5.5a1.5 1.5 0 0 1 3 0V12m0-3.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.5-3L3.3 14.5a1.6 1.6 0 0 1 2.5-2L8 15" />
  ),
  note: (
    <path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0m11-2a3 3 0 1 1-6 0 3 3 0 1 1 6 0" />
  ),
  laugh: (
    <path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M7.5 14h9a4.5 4 0 0 1-9 0ZM7 9l2 1m8-1-2 1" />
  ),
  sound: (
    <path d="M4 9v6h4l5 4V5L8 9ZM16.5 9a4 4 0 0 1 0 6m2.5-9a8 8 0 0 1 0 12" />
  ),
  silence: <path d="M4 9v6h4l5 4V5L8 9ZM17 9.5l5 5m0-5-5 5" />,
  close: <path d="M5 5l14 14M5 19 19 5" />,
  down: <path d="m4 8 8 8 8-8" />,
  next: <path d="m9 5 7 7-7 7" />,
  previous: <path d="m15 5-7 7 7 7" />,
  arrow: <path d="M4 12h16m-7-7 7 7-7 7" />,
  back: <path d="M20 12H4m7-7-7 7 7 7" />,
  go: <path d="M3 4l8 8-8 8m10-16 8 8-8 8" />,
  person: (
    <path d="M3 21v-1a9 6 0 0 1 18 0v1M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 1 0 0 9" />
  ),
  people: (
    <path d="M2 20v-1a6 5 0 0 1 12 0v1M8 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8m8-7a4 4 0 0 1 0 7m1 4q5 0 5 5" />
  ),
  addPerson: (
    <path d="M2 20v-1a6 5 0 0 1 12 0v1M8 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8M19 7v8m-4-4h8" />
  ),
  bolt: <path d="M13 1 3 14h7l-1 9L21 9h-8z" {...filled} />,
  crown: <path d="M2 5l5 4 5-7 5 7 5-4-3 13H5zm3 15h14v2H5z" {...filled} />,
  removePerson: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2 20v-1a7 5 0 0 1 14 0v1M16 9h6" />
    </>
  ),
  moon: <path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </>
  ),
  heart: (
    <path d="M12 21S2 15 2 8.7C2 3.2 8.6 1.2 12 5.9 15.4 1.2 22 3.2 22 8.7 22 15 12 21 12 21Z" />
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <path d="m16 16 5 5" />
    </>
  ),
  dice: (
    <g transform="rotate(-15 12 12)">
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path
        strokeWidth="2.9"
        d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"
      />
    </g>
  ),
  link: (
    <path d="M10 13.8a5 5 0 0 0 7.3.2l3-3a5 5 0 0 0-7.1-7.1l-1.6 1.6M14 10.2a5 5 0 0 0-7.3-.2l-3 3a5 5 0 0 0 7.1 7.1l1.6-1.6" />
  ),
  code: <path d="m7 6-5 6 5 6m10-12 5 6-5 6M14 4l-4 16" />,
  approve: <path d="M3 6l9-4 9 4v5q0 7-9 11-9-4-9-11ZM8 12l3 3 5-6" />,
  logout: <path d="M10 3H4v18h6M9 12h13m-5-5 5 5-5 5" />,
};

export type IconName = keyof typeof symbols;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {symbols[name]}
    </svg>
  );
}
