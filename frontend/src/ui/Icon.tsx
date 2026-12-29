const symbols = {
  crown: <path d="M3 6l5 4 4-7 4 7 5-4-2 12H5zM5 21h14" />,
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
  palette: (
    <>
      <path d="M12 2a10 10 0 0 0 0 20q4 0 2-3t3-3C24 16 24 2 12 2Z" />
      {[
        [7, 9],
        [12, 6.6],
        [17, 9],
        [6.5, 14],
      ].map(([x, y]) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r="1.35"
          fill="currentColor"
          stroke="none"
        />
      ))}
    </>
  ),
  down: <path d="m6 9 6 6 6-6" />,
  heart: (
    <path d="M12 21S2 15 2 8.7C2 3.2 8.6 1.2 12 5.9 15.4 1.2 22 3.2 22 8.7 22 15 12 21 12 21Z" />
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 5a3.5 3.5 0 0 1 0 6.5m2 3a5 5 0 0 1 4 5" />
    </>
  ),
  trophy: (
    <path d="M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3q0 5 4.5 5.500M17 5h4q0 5-4.500 5.500M12 14v4m-4 3h8m-6-3h4" />
  ),
  bolt: (
    <path
      d="M13 2 4 14h6l-1 8 9-12h-6Z"
      fill="currentColor"
      strokeLinejoin="round"
    />
  ),
  bag: <path d="M5 8h14l1 13H4ZM8.5 10V7a3.5 3.5 0 0 1 7 0v3" />,
  addPerson: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M19 6v6m-3-3h6" />
    </>
  ),
  play: (
    <path
      d="M6.5 5Q6.5 3 8.5 4L20 11q1.6 1 0 2L8.5 20q-2 1-2-1Z"
      fill="currentColor"
      stroke="none"
    />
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
  grid: (
    <g fill="currentColor" stroke="none">
      {[2, 13.5].flatMap((x) =>
        [2, 13.5].map((y) => (
          <rect key={x + "-" + y} x={x} y={y} width="8.5" height="8.5" rx="2" />
        )),
      )}
    </g>
  ),
  code: <path d="m7 6-5 6 5 6m10-12 5 6-5 6M14 4l-4 16" />,
  approve: <path d="M3 6l9-4 9 4v5q0 7-9 11-9-4-9-11ZM8 12l3 3 5-6" />,
  logout: <path d="M10 3H4v18h6M9 12h13m-5-5 5 5-5 5" />,
  spin: <path d="M5 8a9 9 0 1 1 0 9M5 2v6h6" />,
  pause: <path d="M8 5v14m8-14v14" strokeWidth="4" />,
  arrow: <path d="M3 12h18m-8-8 8 8-8 8" />,
};
export function Icon({ name }: { name: keyof typeof symbols }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {symbols[name]}
    </svg>
  );
}
