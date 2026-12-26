const symbols = {
  pad: (
    <>
      <path d="M7.5 5h9c2.6 0 3.8 2.8 4.5 6l1 5.3c.6 3.2-2.6 4.1-4.3 2.3L15.3 16H8.7l-2.4 2.6C4.6 20.4 1.4 19.5 2 16.3L3 11c.7-3.2 1.9-6 4.5-6Z" />
      <path d="M6 10.5h4m-2-2v4m7-1h.1m2.4-2h.1" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 5a3.5 3.5 0 0 1 0 6.5m2 3a5 5 0 0 1 4 5" />
    </>
  ),
  star: (
    <path d="m12 2 3.2 6.5 7.3 1-5.3 5.2 1.3 7.2-6.5-3.4-6.5 3.4 1.3-7.2-5.3-5.2 7.3-1Z" />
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
