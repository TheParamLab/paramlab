import { useId } from "react";

export function FlowView({
  flow,
  inlet,
  volume,
  color,
}: {
  flow: number;
  inlet: boolean;
  volume: string;
  color: string;
}) {
  const id = useId();
  const paint = (name: string) => `url(#${id}-${name})`;
  return (
    <svg
      viewBox="0 0 480 390"
      className="w-full [mask-image:linear-gradient(black_91%,transparent)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-metal`}>
          {[
            "#161f26",
            "#778793",
            "#29343e",
            "#0c1219",
            "#43505a",
            "#19242d",
          ].map((c, i) => (
            <stop key={c} offset={i / 5} stopColor={c} />
          ))}
        </linearGradient>
        <linearGradient id={`${id}-glass`}>
          {["#965215", "#ffbb43", "#fff1ac", "#ab5d0f", "#5d320d"].map(
            (c, i) => (
              <stop key={c} offset={i / 4} stopColor={c} />
            ),
          )}
        </linearGradient>
        <linearGradient id={`${id}-oil`}>
          {[
            "#aa4702",
            "#ffae12",
            "#fff5bc",
            "#ffba14",
            "#cd5d00",
            "#ffda6d",
          ].map((c, i) => (
            <stop key={c} offset={i / 5} stopColor={c} />
          ))}
        </linearGradient>
        <pattern
          id={`${id}-mesh`}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 0L5 5M0 5L5 0" stroke="#e8dac0" strokeWidth=".8" />
        </pattern>
      </defs>
      <g fill="none" stroke="#bce9ff" opacity=".19">
        <path d="M39 87H442M39 313H442M197 8V382" strokeDasharray="3 7" />
        {[43, 437].map((x) => (
          <path key={x} d={`M${x} 79v16m-8 -8h16m-8 218v16m-8 -8h16`} />
        ))}
      </g>
      <path
        d="M271 111Q356 106 375 163L353 277Q349 303 322 303H220V277H309Q321 277 323 264L337 176Q341 143 270 143Z"
        fill={paint("metal")}
        stroke="#8495a3"
        strokeWidth="2"
      />
      <path
        d="M335 222L329 264Q326 282 311 282H240"
        stroke="#ffb63e"
        strokeWidth="4"
        fill="none"
      />
      <path
        d="M59 86L150 234Q197 252 244 234L335 86Z"
        fill={paint("glass")}
        fillOpacity=".42"
        stroke="#ffbd56"
        strokeWidth="2"
      />
      <path d="M80 114L156 235H238L314 114" fill="#060c11" opacity=".52" />
      <path
        d="M110 144L162 228H232L284 144"
        fill={paint("oil")}
        opacity={flow ? 0.68 : 0}
        className="transition-opacity duration-[220ms] motion-reduce:transition-none"
      />
      <ellipse
        cx="197"
        cy="144"
        rx="87"
        ry="10"
        fill={paint("oil")}
        opacity={flow ? 0.96 : 0}
        className="transition-opacity duration-[220ms] motion-reduce:transition-none"
      />
      <path
        d="M58 84V104C58 147 336 147 336 104V84"
        fill={paint("metal")}
        stroke="#86929b"
      />
      <ellipse
        cx="197"
        cy="84"
        rx="139"
        ry="33"
        fill="#472c13"
        stroke={paint("glass")}
        strokeWidth="9"
      />
      <ellipse
        cx="197"
        cy="90"
        rx="123"
        ry="21"
        fill={paint("mesh")}
        stroke="#debc85"
      />
      <path
        d="M113 138l45 77m-41 -69h22m-13 15h13m-4 15h22m-13 15h13m-4 15h22"
        stroke="#ffdb88"
        fill="none"
        strokeWidth="2"
      />
      <rect
        x="149"
        y="225"
        width="96"
        height="79"
        rx="16"
        fill={paint("metal")}
        stroke="#728591"
      />
      <rect
        x="161"
        y="234"
        width="72"
        height="60"
        rx="11"
        fill="#0b1014"
        stroke="#c28c3d"
        strokeWidth="2"
      />
      <path d="M157 303H237L226 320H168Z" fill={paint("metal")} />
      <rect
        x="171"
        y="318"
        width="52"
        height="32"
        rx="6"
        fill={paint("metal")}
      />
      <path
        d="M170 324h54m-54 7h54m-54 7h54"
        stroke="#71808b"
        strokeWidth="3"
      />
      <g opacity={flow ? 1 : 0}>
        <rect
          x={197 - flow / 2}
          y="90"
          width={flow}
          height="303"
          fill={paint("oil")}
        />
        <path
          className="animate-funnel-stream motion-reduce:animate-none"
          d="M197 93V390"
          stroke="#fff9cd"
          strokeWidth="2"
          strokeDasharray="14 27 4 9"
        />
      </g>
      {[177, 217].map((x, i) => (
        <g key={x} stroke={color} fill="none" transform={`translate(${x} 264)`}>
          <circle r="13" opacity=".45" />
          <path strokeWidth="3" d={i ? "M6 -5L0 0L6 5" : "M-6 -5L0 0L-6 5"} />
        </g>
      ))}
      <g transform="translate(282 109) rotate(-8 64 42)">
        <rect
          width="128"
          height="90"
          rx="20"
          fill="#212b33"
          stroke="#778791"
          strokeWidth="2"
        />
        <rect
          x="9"
          y="8"
          width="110"
          height="53"
          rx="10"
          fill="#02070a"
          stroke={color}
        />
        <text
          x="64"
          y="43"
          fill={color}
          textAnchor="middle"
          fontFamily="monospace"
          fontSize="24"
        >
          {volume} л
        </text>
        {[35, 64, 93].map((x) => (
          <rect
            key={x}
            x={x - 11}
            y="68"
            width="22"
            height="13"
            rx="5"
            fill="#11181e"
            stroke="#586671"
          />
        ))}
        <circle cx="113" cy="74" r="4" fill={color} />
      </g>
      {inlet && (
        <g>
          <path
            d="M-12 8C79 8 179 8 197 90"
            fill="none"
            stroke="#f59b0e"
            strokeWidth={flow + 2}
          />
          <path
            d="M-12 8C79 8 179 8 197 90"
            fill="none"
            stroke="#ffe597"
            strokeWidth={flow / 2}
          />
          <path
            className="animate-funnel-stream motion-reduce:animate-none"
            d="M-12 8C79 8 179 8 197 90"
            fill="none"
            stroke="#fffce1"
            strokeWidth="3"
            strokeDasharray="22 18"
          />
          <path d="M-2 0H82V28H-2" fill={paint("metal")} stroke="#8a979f" />
          <path d="M70 1V27M77 1V27" stroke="#fbb947" strokeWidth="3" />
          <ellipse
            className="origin-[197px_90px] animate-funnel-ripple motion-reduce:animate-none"
            cx="197"
            cy="90"
            rx="51"
            ry="10"
            fill="none"
            stroke="#ffce5e"
            strokeWidth="2"
          />
        </g>
      )}
    </svg>
  );
}
