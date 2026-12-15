export function TacticalVisual({
  label = 'PSG · xG SHOT & PRESSING MAP',
  metric = '2.71 xG',
}: {
  label?: string;
  metric?: string;
}) {
  return (
    <div className="relative w-full h-full bg-[#0A0F1A] overflow-hidden flex items-center justify-center select-none">
      <div
        className="absolute inset-0 opacity-75"
        style={{
          background:
            'radial-gradient(circle at 68% 45%, rgba(0,229,255,0.22), transparent 52%), radial-gradient(circle at 30% 62%, rgba(198,255,0,0.16), transparent 48%)',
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
          rx="4"
          fill="rgba(17,21,32,0.75)"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1.5"
        />
        {/* Halfway line & center circle */}
        <line
          x1="320"
          y1="28"
          x2="320"
          y2="332"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.5"
        />
        <circle
          cx="320"
          cy="180"
          r="52"
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.5"
        />
        {/* Right attacking penalty box */}
        <rect
          x="484"
          y="96"
          width="120"
          height="168"
          fill="rgba(0,229,255,0.05)"
          stroke="rgba(0,229,255,0.26)"
          strokeWidth="1.5"
        />
        <rect
          x="558"
          y="138"
          width="46"
          height="84"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1.2"
        />
        {/* Left penalty box */}
        <rect
          x="36"
          y="96"
          width="120"
          height="168"
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.2"
        />

        {/* Passing network vectors */}
        <g stroke="#00E5FF" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="5 4">
          <line x1="210" y1="215" x2="342" y2="142" />
          <line x1="342" y1="142" x2="462" y2="108" />
          <line x1="342" y1="142" x2="495" y2="178" />
          <line x1="462" y1="108" x2="532" y2="156" />
          <line x1="378" y1="240" x2="495" y2="178" />
        </g>

        {/* Shot trajectory arrows into goal */}
        <g stroke="#C6FF00" strokeWidth="2.2" strokeOpacity="0.85">
          <line x1="528" y1="154" x2="598" y2="172" />
          <line x1="504" y1="196" x2="598" y2="184" />
          <line x1="472" y1="132" x2="596" y2="168" strokeOpacity="0.45" />
        </g>

        {/* High-xG nodes */}
        <circle cx="528" cy="154" r="11" fill="#C6FF00" fillOpacity="0.92" />
        <circle cx="528" cy="154" r="20" fill="#C6FF00" fillOpacity="0.2" />
        <circle cx="504" cy="196" r="8" fill="#C6FF00" fillOpacity="0.85" />
        <circle cx="462" cy="108" r="7" fill="#00E5FF" fillOpacity="0.88" />
        <circle cx="342" cy="142" r="7" fill="#00E5FF" fillOpacity="0.85" />
        <circle cx="378" cy="240" r="6" fill="#00E5FF" fillOpacity="0.7" />
        <circle cx="210" cy="215" r="6" fill="#94A3B8" fillOpacity="0.7" />

        {/* Subtle telemetry strip bottom */}
        <text
          x="52"
          y="314"
          fill="rgba(226,232,240,0.75)"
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
          fill="#C6FF00"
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
