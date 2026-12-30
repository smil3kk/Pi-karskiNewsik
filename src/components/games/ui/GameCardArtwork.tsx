import { memo, useId } from 'react';
import type { GameId } from '../../../utils/gamesEngine';

export interface GameCardArtworkProps {
  gameId: GameId;
  accentHex: string;
}

/**
 * Custom lightweight inline SVG cover banners for all 13 VeloGoal arcade games.
 * Strictly zero external data imports so GamesHubView stays outside lazy player chunks.
 */
export const GameCardArtwork = memo(function GameCardArtwork({
  gameId,
  accentHex,
}: GameCardArtworkProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `art-bg-${uid}`;
  const glowId = `art-glow-${uid}`;
  const goldId = `art-gold-${uid}`;

  const renderScene = () => {
    switch (gameId) {
      case 'grid':
        // Glowing 3×3 crest grid
        return (
          <g>
            {/* Top column crest medallions */}
            {[112, 146, 180].map((cx, i) => (
              <g key={`c-${i}`} transform={`translate(${cx}, 14)`}>
                <path
                  d="M0 -8 L8 -5 V2 C8 6.5 4.2 9.5 0 11 C-4.2 9.5 -8 6.5 -8 2 V-5 Z"
                  fill={i === 0 ? '#0A84FF' : i === 1 ? '#30D158' : '#FFB340'}
                  fillOpacity="0.88"
                  stroke="#FFFFFF"
                  strokeOpacity="0.45"
                  strokeWidth="0.9"
                />
              </g>
            ))}
            {/* Left row crest medallions */}
            {[36, 56, 76].map((cy, i) => (
              <g key={`r-${i}`} transform={`translate(82, ${cy})`}>
                <circle
                  r="7"
                  fill={i === 0 ? '#EF4444' : i === 1 ? '#38BDF8' : '#A855F7'}
                  fillOpacity="0.85"
                  stroke="#FFFFFF"
                  strokeOpacity="0.45"
                  strokeWidth="0.9"
                />
                <circle r="2.6" fill="#FFFFFF" fillOpacity="0.8" />
              </g>
            ))}
            {/* 3×3 illuminated puzzle cells */}
            {[0, 1, 2].map((r) =>
              [0, 1, 2].map((c) => {
                const x = 98 + c * 34;
                const y = 27 + r * 20;
                const solved = (r === 0 && c < 2) || (r === 1 && c === 1) || (r === 2 && c === 2);
                const rare = r === 1 && c === 1;
                return (
                  <g key={`cell-${r}-${c}`}>
                    <rect
                      x={x}
                      y={y}
                      width="28"
                      height="16"
                      rx="4.5"
                      fill={
                        rare
                          ? '#0A84FF'
                          : solved
                            ? '#30D158'
                            : '#FFFFFF'
                      }
                      fillOpacity={rare ? '0.32' : solved ? '0.24' : '0.07'}
                      stroke={
                        rare
                          ? '#5AC8FA'
                          : solved
                            ? '#4ADE80'
                            : '#FFFFFF'
                      }
                      strokeOpacity={solved ? '0.78' : '0.16'}
                      strokeWidth="1"
                    />
                    {solved ? (
                      <path
                        d={`M${x + 10} ${y + 8.5} L${x + 13} ${y + 11.2} L${x + 18.5} ${y + 5.2}`}
                        fill="none"
                        stroke={rare ? '#7DD3FC' : '#86EFAC'}
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ) : (
                      <path
                        d={`M${x + 14} ${y + 5.5} V${y + 10.5} M${x + 11.5} ${y + 8} H${x + 16.5}`}
                        stroke="#FFFFFF"
                        strokeOpacity="0.28"
                        strokeWidth="1.2"
                        strokeLinecap="round"
                      />
                    )}
                  </g>
                );
              })
            )}
          </g>
        );

      case 'connections': {
        // 4-color metallic tile cluster
        const rows = [
          { y: 12, color: '#FFB340', stroke: '#FDE68A' },
          { y: 31, color: '#30D158', stroke: '#86EFAC' },
          { y: 50, color: '#0A84FF', stroke: '#7DD3FC' },
          { y: 69, color: '#BF5AF2', stroke: '#E9D5FF' },
        ];
        return (
          <g>
            {rows.map((row, rIdx) => (
              <g key={row.color}>
                {[0, 1, 2, 3].map((cIdx) => {
                  const x = 58 + cIdx * 42 + (rIdx % 2 === 1 ? 5 : 0);
                  return (
                    <g key={cIdx}>
                      <rect
                        x={x}
                        y={row.y}
                        width="35"
                        height="14"
                        rx="4.5"
                        fill={row.color}
                        fillOpacity={rIdx === 0 || cIdx === rIdx ? '0.32' : '0.18'}
                        stroke={row.stroke}
                        strokeOpacity="0.6"
                        strokeWidth="0.9"
                      />
                      <circle
                        cx={x + 8}
                        cy={row.y + 7}
                        r="3.2"
                        fill={row.stroke}
                        fillOpacity="0.82"
                      />
                      <rect
                        x={x + 14}
                        y={row.y + 5.5}
                        width="15"
                        height="3"
                        rx="1.5"
                        fill="#FFFFFF"
                        fillOpacity="0.6"
                      />
                    </g>
                  );
                })}
              </g>
            ))}
          </g>
        );
      }

      case 'career':
        // Club transfer trail with glowing directional arrows
        return (
          <g>
            <path
              d="M44 58 C78 24, 114 24, 140 50 C166 74, 200 68, 232 34"
              fill="none"
              stroke="#30D158"
              strokeOpacity="0.5"
              strokeWidth="2.2"
              strokeDasharray="5 4"
              strokeLinecap="round"
            />
            {[
              { x: 46, y: 56, c: '#EF4444' },
              { x: 106, y: 34, c: '#0A84FF' },
              { x: 168, y: 60, c: '#FFB340' },
              { x: 230, y: 35, c: '#30D158' },
            ].map((node, i) => (
              <g key={i} transform={`translate(${node.x}, ${node.y})`}>
                <circle r="15" fill={node.c} fillOpacity="0.16" />
                <path
                  d="M0 -10 L9 -6.5 V2 C9 7.2 4.8 10.6 0 12.2 C-4.8 10.6 -9 7.2 -9 2 V-6.5 Z"
                  fill={node.c}
                  fillOpacity="0.88"
                  stroke="#FFFFFF"
                  strokeOpacity="0.55"
                  strokeWidth="1"
                />
                {i === 3 ? (
                  <text
                    x="0"
                    y="1.5"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#051B0D"
                    fontSize="11"
                    fontWeight="900"
                  >
                    ?
                  </text>
                ) : (
                  <circle cy="0" r="2.8" fill="#FFFFFF" fillOpacity="0.85" />
                )}
              </g>
            ))}
          </g>
        );

      case 'bingo':
        // 4×4 bingo matrix with glowing golden diagonal win line
        return (
          <g>
            {[0, 1, 2, 3].map((r) =>
              [0, 1, 2, 3].map((c) => {
                const x = 86 + c * 28;
                const y = 11 + r * 18;
                const onDiag = r === c;
                return (
                  <rect
                    key={`${r}-${c}`}
                    x={x}
                    y={y}
                    width="22"
                    height="14"
                    rx="3.5"
                    fill={onDiag ? '#FFB340' : '#FFFFFF'}
                    fillOpacity={onDiag ? '0.32' : '0.07'}
                    stroke={onDiag ? '#FDE68A' : '#FFFFFF'}
                    strokeOpacity={onDiag ? '0.85' : '0.16'}
                    strokeWidth="1"
                  />
                );
              })
            )}
            <line
              x1="97"
              y1="18"
              x2="181"
              y2="72"
              stroke="#FFB340"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeOpacity="0.92"
            />
            {[0, 1, 2, 3].map((i) => (
              <circle
                key={i}
                cx={97 + i * 28}
                cy={18 + i * 18}
                r="3.4"
                fill="#FEF08A"
              />
            ))}
          </g>
        );

      case 'higher_lower':
        // VS lightning split duel
        return (
          <g>
            {/* Left duel panel */}
            <rect
              x="28"
              y="18"
              width="86"
              height="56"
              rx="10"
              fill="#FF375F"
              fillOpacity="0.16"
              stroke="#FF6482"
              strokeOpacity="0.45"
              strokeWidth="1"
            />
            <rect x="42" y="48" width="12" height="16" rx="2.5" fill="#FF6482" fillOpacity="0.85" />
            <rect x="59" y="36" width="12" height="28" rx="2.5" fill="#FF375F" />
            <rect x="76" y="28" width="12" height="36" rx="2.5" fill="#FDA4AF" />
            {/* Right duel panel */}
            <rect
              x="166"
              y="18"
              width="86"
              height="56"
              rx="10"
              fill="#0A84FF"
              fillOpacity="0.16"
              stroke="#5AC8FA"
              strokeOpacity="0.45"
              strokeWidth="1"
            />
            <rect x="180" y="30" width="12" height="34" rx="2.5" fill="#7DD3FC" />
            <rect x="197" y="42" width="12" height="22" rx="2.5" fill="#0A84FF" />
            <rect x="214" y="50" width="12" height="14" rx="2.5" fill="#38BDF8" fillOpacity="0.85" />
            {/* Central Lightning Split + VS emblem */}
            <path
              d="M148 8 L131 46 H144 L132 84 L152 44 H139 Z"
              fill={`url(#${goldId})`}
              stroke="#FEF08A"
              strokeWidth="0.7"
              strokeLinejoin="round"
            />
          </g>
        );

      case 'sprint':
        // Luminous 60s stopwatch with speed arcs
        return (
          <g>
            {/* Speed streaks */}
            <line x1="36" y1="34" x2="88" y2="34" stroke="#5AC8FA" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
            <line x1="52" y1="48" x2="84" y2="48" stroke="#5AC8FA" strokeOpacity="0.7" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="40" y1="62" x2="90" y2="62" stroke="#5AC8FA" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
            <line x1="192" y1="34" x2="244" y2="34" stroke="#5AC8FA" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
            <line x1="196" y1="48" x2="228" y2="48" stroke="#5AC8FA" strokeOpacity="0.7" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="190" y1="62" x2="240" y2="62" stroke="#5AC8FA" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
            {/* Stopwatch ring */}
            <rect x="131" y="9" width="18" height="5" rx="2.5" fill="#7DD3FC" />
            <circle cx="140" cy="48" r="30" fill="#0A84FF" fillOpacity="0.12" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="4" />
            <circle
              cx="140"
              cy="48"
              r="30"
              fill="none"
              stroke="#5AC8FA"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray="140 52"
              transform="rotate(-90 140 48)"
            />
            <text
              x="140"
              y="50"
              textAnchor="middle"
              dominantBaseline="central"
              fill="#F0F9FF"
              fontSize="17"
              fontWeight="900"
              style={{ fontFamily: 'ui-monospace, SFMono-Regular, monospace' }}
            >
              60s
            </text>
          </g>
        );

      case 'top10':
        // Golden podium + leaderboard glow
        return (
          <g>
            {/* #2 Silver step */}
            <rect
              x="64"
              y="44"
              width="44"
              height="36"
              rx="6"
              fill="#94A3B8"
              fillOpacity="0.24"
              stroke="#CBD5E1"
              strokeOpacity="0.55"
              strokeWidth="1"
            />
            <text x="86" y="62" textAnchor="middle" fill="#E2E8F0" fontSize="13" fontWeight="800">2</text>
            {/* #1 Gold center podium */}
            <rect
              x="114"
              y="26"
              width="52"
              height="54"
              rx="7"
              fill={`url(#${goldId})`}
              fillOpacity="0.28"
              stroke="#FDE047"
              strokeOpacity="0.85"
              strokeWidth="1.2"
            />
            {/* Mini crown */}
            <path
              d="M128 21 L131 11 L137 16 L140 9 L143 16 L149 11 L152 21 Z"
              fill={`url(#${goldId})`}
            />
            <text x="140" y="54" textAnchor="middle" fill="#FEF08A" fontSize="17" fontWeight="900">1</text>
            {/* #3 Bronze step */}
            <rect
              x="172"
              y="52"
              width="44"
              height="28"
              rx="6"
              fill="#D97706"
              fillOpacity="0.22"
              stroke="#FBBF24"
              strokeOpacity="0.5"
              strokeWidth="1"
            />
            <text x="194" y="69" textAnchor="middle" fill="#FDE68A" fontSize="13" fontWeight="800">3</text>
          </g>
        );

      case 'legacy':
        // Glowing heritage player dossier card
        return (
          <g>
            {/* Outer player dossier card */}
            <rect
              x="92"
              y="10"
              width="96"
              height="72"
              rx="11"
              fill="#30D158"
              fillOpacity="0.14"
              stroke="#4ADE80"
              strokeOpacity="0.55"
              strokeWidth="1.1"
            />
            {/* Silhouette portrait */}
            <circle cx="122" cy="34" r="9.5" fill="#0B1320" stroke="#4ADE80" strokeWidth="1.2" />
            <path d="M107 62 C108.5 50 114 46 122 46 C130 46 135.5 50 137 62 Z" fill="#0B1320" stroke="#4ADE80" strokeWidth="1.2" />
            {/* Stat bars */}
            <rect x="146" y="24" width="32" height="5" rx="2.5" fill="#86EFAC" fillOpacity="0.85" />
            <rect x="146" y="34" width="24" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.45" />
            <rect x="146" y="43" width="28" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.35" />
            {/* Trophy stars */}
            {[150, 160, 170].map((cx) => (
              <circle key={cx} cx={cx} cy="58" r="3" fill="#FDE047" />
            ))}
            {/* Floating side clue pills */}
            <rect x="34" y="26" width="44" height="14" rx="7" fill="#38BDF8" fillOpacity="0.18" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="0.9" />
            <rect x="202" y="50" width="44" height="14" rx="7" fill="#30D158" fillOpacity="0.18" stroke="#4ADE80" strokeOpacity="0.45" strokeWidth="0.9" />
          </g>
        );

      case 'link':
        // Glowing player chain network
        return (
          <g>
            <line x1="60" y1="46" x2="140" y2="46" stroke="#C084FC" strokeWidth="2.4" strokeOpacity="0.7" />
            <line x1="140" y1="46" x2="220" y2="46" stroke="#38BDF8" strokeWidth="2.4" strokeOpacity="0.7" />
            {/* Club link pills on edges */}
            <rect x="86" y="39" width="28" height="14" rx="7" fill="#1E1B4B" stroke="#C084FC" strokeWidth="1.1" />
            <rect x="166" y="39" width="28" height="14" rx="7" fill="#0C223A" stroke="#38BDF8" strokeWidth="1.1" />
            {/* 3 Player avatar nodes */}
            {[
              { x: 54, c: '#BF5AF2', r: 16 },
              { x: 140, c: '#5AC8FA', r: 18 },
              { x: 226, c: '#30D158', r: 16 },
            ].map((n, i) => (
              <g key={i} transform={`translate(${n.x}, 46)`}>
                <circle r={n.r + 5} fill={n.c} fillOpacity="0.15" />
                <circle r={n.r} fill="#0F172A" stroke={n.c} strokeWidth="1.8" />
                <circle cy="-3" r="4.5" fill={n.c} fillOpacity="0.85" />
                <path d="M-7 9 C-6 4 6 4 7 9" fill="none" stroke={n.c} strokeWidth="2" strokeLinecap="round" />
              </g>
            ))}
          </g>
        );

      case 'squad_slice':
        // Illuminated pitch formation (4-3-3)
        return (
          <g>
            {/* Glowing stadium pitch */}
            <rect
              x="44"
              y="10"
              width="192"
              height="72"
              rx="9"
              fill="#064E3B"
              fillOpacity="0.45"
              stroke="#34D399"
              strokeOpacity="0.45"
              strokeWidth="1.1"
            />
            <line x1="140" y1="10" x2="140" y2="82" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1" />
            <circle cx="140" cy="46" r="14" fill="none" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1" />
            <rect x="44" y="28" width="18" height="36" fill="none" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1" />
            <rect x="218" y="28" width="18" height="36" fill="none" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1" />
            {/* 11 luminous formation nodes */}
            {[
              [58, 46],
              [92, 20], [92, 37], [92, 55], [92, 72],
              [140, 24], [140, 46], [140, 68],
              [194, 24], [204, 46], [194, 68],
            ].map(([cx, cy], i) => (
              <g key={i}>
                <circle cx={cx} cy={cy} r="6.5" fill="#FFB340" fillOpacity="0.22" />
                <circle
                  cx={cx}
                  cy={cy}
                  r="3.8"
                  fill={i === 0 ? '#38BDF8' : '#FFB340'}
                  stroke="#FFFFFF"
                  strokeWidth="0.9"
                />
              </g>
            ))}
          </g>
        );

      case 'tactical_iq':
        // Tactical whiteboard arrows & pressing trap
        return (
          <g>
            <rect
              x="44"
              y="10"
              width="192"
              height="72"
              rx="9"
              fill="#1E102B"
              fillOpacity="0.72"
              stroke="#FF375F"
              strokeOpacity="0.45"
              strokeWidth="1.1"
            />
            {/* Half-space highlight zone */}
            <rect x="148" y="16" width="54" height="28" rx="6" fill="#FF375F" fillOpacity="0.2" stroke="#FF6482" strokeDasharray="3 2" strokeWidth="1" />
            <line x1="140" y1="10" x2="140" y2="82" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1" />
            {/* Curved tactical arrows */}
            <path
              d="M78 62 Q112 34 166 28"
              fill="none"
              stroke="#FFB340"
              strokeWidth="2.2"
              strokeDasharray="4 3"
              strokeLinecap="round"
            />
            <polygon points="172,27 163,23 165,32" fill="#FFB340" />
            <path
              d="M94 30 Q138 56 184 56"
              fill="none"
              stroke="#FF6482"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <polygon points="190,56 181,51.5 181,60.5" fill="#FF6482" />
            {/* X & O tactical markers */}
            <circle cx="76" cy="64" r="5" fill="#0A84FF" stroke="#FFFFFF" strokeWidth="1.1" />
            <circle cx="94" cy="28" r="5" fill="#0A84FF" stroke="#FFFFFF" strokeWidth="1.1" />
            <path d="M198 25 L206 33 M206 25 L198 33" stroke="#FDA4AF" strokeWidth="2" strokeLinecap="round" />
            <path d="M198 52 L206 60 M206 52 L198 60" stroke="#FDA4AF" strokeWidth="2" strokeLinecap="round" />
          </g>
        );

      case 'memory_xi':
        // Illuminated flash-recall pitch grid with memory pulse waves
        return (
          <g>
            {/* Concentric memory pulse rings */}
            <circle cx="140" cy="46" r="38" fill="none" stroke="#5AC8FA" strokeOpacity="0.18" strokeWidth="1.2" />
            <circle cx="140" cy="46" r="25" fill="none" stroke="#A78BFA" strokeOpacity="0.32" strokeWidth="1.2" strokeDasharray="4 3" />
            <circle cx="140" cy="46" r="13" fill="#5AC8FA" fillOpacity="0.22" stroke="#7DD3FC" strokeWidth="1.4" />
            {/* Memory XI card nodes */}
            {[
              [72, 26, true], [72, 66, true],
              [106, 46, true], [140, 20, true], [140, 72, false],
              [174, 46, true], [208, 26, false], [208, 66, true],
            ].map(([x, y, lit], i) => (
              <g key={i}>
                <rect
                  x={Number(x) - 10}
                  y={Number(y) - 8}
                  width="20"
                  height="16"
                  rx="4"
                  fill={lit ? '#5AC8FA' : '#A855F7'}
                  fillOpacity={lit ? '0.26' : '0.16'}
                  stroke={lit ? '#7DD3FC' : '#C084FC'}
                  strokeOpacity="0.7"
                  strokeWidth="1"
                />
                <circle cx={Number(x)} cy={Number(y)} r="2.6" fill={lit ? '#E0F2FE' : '#E9D5FF'} />
              </g>
            ))}
            <text x="140" y="47.5" textAnchor="middle" dominantBaseline="central" fill="#E0F2FE" fontSize="10" fontWeight="900">
              XI
            </text>
          </g>
        );

      case 'stadium_detective':
        // Stadium arena + floodlight beams + magnifying loupe
        return (
          <g>
            {/* Floodlight beams */}
            <polygon points="78,12 118,52 94,58" fill="#FDE047" fillOpacity="0.14" />
            <polygon points="202,12 162,52 186,58" fill="#FDE047" fillOpacity="0.14" />
            {/* Stadium outer & inner bowl */}
            <ellipse
              cx="134"
              cy="48"
              rx="66"
              ry="28"
              fill="#0F172A"
              stroke="#34D399"
              strokeOpacity="0.55"
              strokeWidth="1.6"
            />
            <ellipse
              cx="134"
              cy="48"
              rx="48"
              ry="18"
              fill="#065F46"
              fillOpacity="0.55"
              stroke="#6EE7B7"
              strokeOpacity="0.45"
              strokeWidth="1"
            />
            <line x1="134" y1="30" x2="134" y2="66" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="1" />
            <circle cx="134" cy="48" r="6" fill="none" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="1" />
            {/* Magnifying loupe inspecting the arena */}
            <circle
              cx="166"
              cy="44"
              r="18"
              fill="#34D399"
              fillOpacity="0.12"
              stroke="#6EE7B7"
              strokeWidth="2.4"
            />
            <path d="M158 36 A12 12 0 0 1 174 36" fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="179" y1="57" x2="195" y2="73" stroke="#6EE7B7" strokeWidth="3.8" strokeLinecap="round" />
          </g>
        );

      case 'velomillion':
        // Vibrant arcade stadium pitch + white goal + glowing rocket ball arc into starry cosmos + €30m badge
        return (
          <g>
            {/* Starry cosmos top sky */}
            {[
              [42, 16, 1.2],
              [78, 12, 1.5],
              [122, 18, 1.1],
              [164, 11, 1.7],
              [216, 15, 1.4],
              [248, 24, 1.2],
            ].map(([sx, sy, sr], idx) => (
              <circle
                key={`vm-s-${idx}`}
                cx={sx}
                cy={sy}
                r={sr}
                fill={idx % 2 === 0 ? '#E9D5FF' : '#7DD3FC'}
                fillOpacity="0.85"
              />
            ))}
            {/* Striped lush emerald pitch */}
            <rect x="0" y="64" width="280" height="28" fill="#15803D" fillOpacity="0.72" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <rect
                key={`vm-p-${i}`}
                x={i * 48}
                y="64"
                width="24"
                height="28"
                fill="#22C55E"
                fillOpacity="0.28"
              />
            ))}
            <line x1="0" y1="65" x2="280" y2="65" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1" />
            {/* White goal post on right */}
            <path
              d="M 224 72 L 224 44 L 260 44 L 260 72"
              fill="#FFFFFF"
              fillOpacity="0.08"
              stroke="#FFFFFF"
              strokeOpacity="0.82"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Glowing parabolic rocket trail */}
            <path
              d="M 62 74 Q 112 18 184 22"
              fill="none"
              stroke={`url(#${goldId})`}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M 62 74 Q 112 18 184 22"
              fill="none"
              stroke="#38BDF8"
              strokeOpacity="0.45"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Ball rocket aura & soccer ball at apex */}
            <circle cx="184" cy="22" r="14" fill="#C084FC" fillOpacity="0.28" />
            <circle cx="184" cy="22" r="7.5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />
            <polygon points="184,18.5 187,20.8 185.8,24.4 182.2,24.4 181,20.8" fill="#0F172A" />
            {/* Floating €30m Kosmos Pill */}
            <rect
              x="198"
              y="12"
              width="48"
              height="19"
              rx="9.5"
              fill="#0F172A"
              fillOpacity="0.88"
              stroke="#FBBF24"
              strokeOpacity="0.85"
              strokeWidth="1.1"
            />
            <text
              x="222"
              y="22"
              textAnchor="middle"
              dominantBaseline="central"
              fill="#FDE047"
              fontSize="9.5"
              fontWeight="900"
            >
              €30m
            </text>
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 280 92"
      className="w-full h-full block"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0D111C" />
          <stop offset="55%" stopColor="#121827" />
          <stop offset="100%" stopColor="#090C14" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="42%" r="62%">
          <stop offset="0%" stopColor={accentHex} stopOpacity="0.34" />
          <stop offset="65%" stopColor={accentHex} stopOpacity="0.08" />
          <stop offset="100%" stopColor={accentHex} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FFB340" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      {/* Dark-glass arcade backdrop */}
      <rect width="280" height="92" fill={`url(#${bgId})`} />
      {/* Subtle blueprint dot/grid lines */}
      <path
        d="M0 23 H280 M0 46 H280 M0 69 H280 M70 0 V92 M140 0 V92 M210 0 V92"
        stroke="#FFFFFF"
        strokeOpacity="0.035"
        strokeWidth="0.75"
      />
      {/* Game-colored ambient spotlight */}
      <rect width="280" height="92" fill={`url(#${glowId})`} />
      {renderScene()}
    </svg>
  );
});
