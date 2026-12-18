export function TacticalVisual({
  label = 'LIVE MATCH TELEMETRY',
  metric = 'xG',
}: {
  label?: string;
  metric?: string;
}) {
  return (
    <div className="relative w-full h-full bg-[#050507] overflow-hidden flex items-center justify-center select-none">
      <div
        className="absolute inset-0 opacity-80"
        style={{
          background:
            'radial-gradient(circle at 68% 45%, rgba(10,132,255,0.26), transparent 54%), radial-gradient(circle at 30% 62%, rgba(255,179,64,0.16), transparent 48%)',
        }}
      />
      <svg
        viewBox="0 0 640 360"
        className="w-full h-full object-cover"
        aria-hidden="true"
      >
        {/* Pitch perimeter */}
        <rect
          x="36"
          y="28"
          width="568"
          height="304"
          rx="12"
          fill="rgba(18,19,26,0.78)"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.5"
        />
        {/* Halfway line & center circle */}
        <line
          x1="320"
          y1="28"
          x2="320"
          y2="332"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth="1.5"
        />
        <circle
          cx="320"
          cy="180"
          r="52"
          fill="none"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth="1.5"
        />
        {/* Right attacking penalty box */}
        <rect
          x="484"
          y="96"
          width="120"
          height="168"
          fill="rgba(10,132,255,0.06)"
          stroke="rgba(10,132,255,0.32)"
          strokeWidth="1.5"
        />
        <rect
          x="558"
          y="138"
          width="46"
          height="84"
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1.2"
        />
        {/* Left penalty box */}
        <rect
          x="36"
          y="96"
          width="120"
          height="168"
          fill="none"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth="1.2"
        />

        {/* Passing network vectors */}
        <g stroke="#0A84FF" strokeOpacity="0.6" strokeWidth="2" strokeDasharray="5 4">
          <line x1="210" y1="215" x2="342" y2="142" />
          <line x1="342" y1="142" x2="462" y2="108" />
          <line x1="342" y1="142" x2="495" y2="178" />
          <line x1="462" y1="108" x2="532" y2="156" />
          <line x1="378" y1="240" x2="495" y2="178" />
        </g>

        {/* Shot trajectory arrows into goal */}
        <g stroke="#FFB340" strokeWidth="2.2" strokeOpacity="0.88">
          <line x1="528" y1="154" x2="598" y2="172" />
          <line x1="504" y1="196" x2="598" y2="184" />
          <line x1="472" y1="132" x2="596" y2="168" strokeOpacity="0.45" />
        </g>

        {/* High-xG nodes */}
        <circle cx="528" cy="154" r="11" fill="#FFB340" fillOpacity="0.92" />
        <circle cx="528" cy="154" r="20" fill="#FFB340" fillOpacity="0.22" />
        <circle cx="504" cy="196" r="8" fill="#FFB340" fillOpacity="0.85" />
        <circle cx="462" cy="108" r="7" fill="#0A84FF" fillOpacity="0.9" />
        <circle cx="342" cy="142" r="7" fill="#0A84FF" fillOpacity="0.85" />
        <circle cx="378" cy="240" r="6" fill="#0A84FF" fillOpacity="0.72" />
        <circle cx="210" cy="215" r="6" fill="#A1A1AA" fillOpacity="0.7" />

        {/* Subtle telemetry strip bottom */}
        <text
          x="52"
          y="314"
          fill="rgba(245,245,247,0.78)"
          fontSize="13"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          {label}
        </text>
        <text
          x="588"
          y="314"
          textAnchor="end"
          fill="#FFB340"
          fontSize="15"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          {metric}
        </text>
      </svg>
    </div>
  );
}
