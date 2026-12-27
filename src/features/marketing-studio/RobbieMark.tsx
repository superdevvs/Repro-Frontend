import { useId } from 'react';

export function Mark() {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      className="cine-robbie"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      width="100"
      height="100"
    >
      <defs>
        <linearGradient id={id} x1="41.3887" y1="7.25" x2="41.3887" y2="79.75" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1C48E9" />
          <stop offset="1" stopColor="#92AAFF" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        transform="translate(8.6113 6.5)"
        d="M74.0137 30.8125V79.75H8.76367V30.8125L41.3887 7.25L74.0137 30.8125Z"
      />
      <g fill="#fff">
        <rect x="31.05" y="51" width="14.4" height="15" rx="1.55" />
        <rect x="54.55" y="51" width="14.4" height="15" rx="1.55" />
      </g>
      <g fill="var(--glint)">
        <path
          transform="translate(88 8) scale(1.33)"
          d="M0 -10 C1.5 -3.1 2.8 -1.7 10 0 C2.8 1.7 1.5 3.1 0 10 C-1.5 3.1 -2.8 1.7 -10 0 C-2.8 -1.7 -1.5 -3.1 0 -10Z"
        />
        <path
          transform="translate(101 29) scale(.68)"
          d="M0 -10 C1.5 -3.1 2.8 -1.7 10 0 C2.8 1.7 1.5 3.1 0 10 C-1.5 3.1 -2.8 1.7 -10 0 C-2.8 -1.7 -1.5 -3.1 0 -10Z"
        />
        <path
          transform="translate(0 78) scale(.84)"
          d="M0 -10 C1.5 -3.1 2.8 -1.7 10 0 C2.8 1.7 1.5 3.1 0 10 C-1.5 3.1 -2.8 1.7 -10 0 C-2.8 -1.7 -1.5 -3.1 0 -10Z"
        />
      </g>
    </svg>
  );
}
