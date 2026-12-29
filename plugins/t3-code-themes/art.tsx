// Sidebar header artwork. Nightly and Blueprint are ports of T3 Code's
// SidebarStageBackdrop (pingdotgg/t3code); the rest follow the same rules: a
// 96-unit-tall scene drawn as horizontally repeating tiles inside a very wide
// viewBox, so resizing the sidebar reveals more scene instead of zooming it.
import { useId, type ReactNode } from "react";
import type { BackdropId } from "./backdrops";

const VIEW_BOX = "0 0 8192 96";

function Scene({ id, children }: { id: string; children: ReactNode }) {
  return (
    <svg
      data-t3-art={id}
      width="100%"
      height="100%"
      fill="none"
      preserveAspectRatio="xMinYMin slice"
      viewBox={VIEW_BOX}
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: "block" }}
    >
      {children}
    </svg>
  );
}

function useIds<const K extends string>(...keys: K[]): Record<K, string> {
  const prefix = useId().replaceAll(":", "");
  return Object.fromEntries(keys.map((key) => [key, `${prefix}-${key}`])) as Record<K, string>;
}

// ---------------------------------------------------------------- Night sky

interface NightPalette {
  top: string;
  mid: string;
  bottom: string;
  highlight: string;
  secondary: string;
  tertiary: string;
  line: string;
  glowHighlight: string;
  glowSecondary: string;
  sparkle: string;
}

const NIGHTLY: NightPalette = {
  top: "oklch(0.283792 0.117327 297.201)",
  mid: "oklch(0.227147 0.086086 277.99)",
  bottom: "oklch(0.200528 0.055699 261.216)",
  highlight: "oklch(0.707246 0.157418 252.091)",
  secondary: "oklch(0.600473 0.182225 277.296)",
  tertiary: "oklch(0.62583 0.210886 305.994)",
  line: "oklch(0.938794 0.029114 273.103)",
  glowHighlight: "oklch(0.553749 0.176543 271.958)",
  glowSecondary: "oklch(0.345571 0.117466 273.568)",
  sparkle: "oklch(0.880867 0.057747 269.011)",
};

const STARS = [
  [14, 10, 0.6, 0.85], [38, 22, 0.4, 0.55], [58, 8, 0.5, 0.7], [84, 16, 0.4, 0.5],
  [104, 7, 0.6, 0.8], [126, 20, 0.4, 0.55], [148, 11, 0.5, 0.7], [170, 24, 0.4, 0.5],
  [192, 9, 0.6, 0.8], [214, 18, 0.4, 0.55], [236, 8, 0.5, 0.7], [258, 20, 0.45, 0.6],
  [278, 11, 0.55, 0.75], [26, 34, 0.4, 0.45], [118, 34, 0.4, 0.45], [202, 32, 0.4, 0.5],
  [268, 34, 0.4, 0.45],
] as const;

const SPARKLES = [
  [70, 28],
  [160, 36],
  [246, 26],
] as const;

function StarField({ fill, sparkle }: { fill: string; sparkle: string }) {
  return (
    <>
      <g fill={fill}>
        {STARS.map(([cx, cy, r, opacity]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fillOpacity={opacity} />
        ))}
      </g>
      <g stroke={sparkle} strokeLinecap="round" strokeOpacity="0.7" strokeWidth="0.6">
        {SPARKLES.map(([x, y]) => (
          <path key={`${x}-${y}`} d={`M${x - 1.5} ${y}H${x + 1.5}M${x} ${y - 1.5}V${y + 1.5}`} />
        ))}
      </g>
    </>
  );
}

function NightSky({ id, p }: { id: string; p: NightPalette }) {
  const ids = useIds("sky", "glow", "cloud", "soft", "stars", "glows");
  return (
    <Scene id={id}>
      <defs>
        <linearGradient id={ids.sky} x1="24" y1="0" x2="264" y2="96" gradientUnits="userSpaceOnUse" spreadMethod="reflect">
          <stop stopColor={p.bottom} />
          <stop offset="0.5" stopColor={p.mid} />
          <stop offset="1" stopColor={p.top} />
        </linearGradient>
        <radialGradient id={ids.glow} cx="0" cy="0" r="1" gradientTransform="translate(216 18) rotate(137) scale(120 84)" gradientUnits="userSpaceOnUse">
          <stop stopColor={p.glowHighlight} stopOpacity="0.4" />
          <stop offset="0.5" stopColor={p.glowSecondary} stopOpacity="0.16" />
          <stop offset="1" stopColor={p.bottom} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={ids.cloud} x1="0" y1="60" x2="288" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor={p.highlight} stopOpacity="0.5" />
          <stop offset="0.52" stopColor={p.secondary} stopOpacity="0.62" />
          <stop offset="1" stopColor={p.tertiary} stopOpacity="0.5" />
        </linearGradient>
        <filter id={ids.soft} x="-24" y="-24" width="336" height="144" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <pattern id={ids.stars} width="288" height="96" patternUnits="userSpaceOnUse">
          <StarField fill={p.line} sparkle={p.sparkle} />
        </pattern>
        <pattern id={ids.glows} width="640" height="96" patternUnits="userSpaceOnUse">
          <rect width="640" height="96" fill={`url(#${ids.glow})`} />
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.glows})`} />
      <rect width="100%" height="96" fill={`url(#${ids.stars})`} />
      <g filter={`url(#${ids.soft})`}>
        <path
          d="M-12 88C-12 74 0 63 14 63C18 50 30 41 44 41C58 41 70 49 74 62C79 57 86 54 94 54C110 54 123 66 124 82C132 83 138 88 141 96H-12V88Z"
          fill={`url(#${ids.cloud})`}
        />
      </g>
      <g filter={`url(#${ids.soft})`}>
        <path
          d="M150 96C151 84 161 75 173 75C176 64 186 57 198 57C210 57 220 64 223 75C231 75 238 80 241 87C250 87 257 91 260 96H150Z"
          fill={`url(#${ids.cloud})`}
          fillOpacity="0.8"
        />
      </g>
    </Scene>
  );
}

// ---------------------------------------------------------------- Blueprint

const BP = {
  top: "oklch(0.581473 0.149124 256.9)",
  mid: "oklch(0.456509 0.159377 261.945)",
  bottom: "oklch(0.291327 0.136578 267.649)",
  highlight: "oklch(0.951597 0.037289 215.482)",
  secondary: "oklch(0.794668 0.12136 235.46)",
  tertiary: "oklch(0.678991 0.170261 275.365)",
  line: "oklch(0.959666 0.029238 218.179)",
  celesteHighlight: "oklch(0.968763 0.045822 196.42)",
  celesteSecondary: "oklch(0.827395 0.126071 211.26)",
  violetHighlight: "oklch(0.895381 0.053248 286.447)",
  grid: "oklch(0.966822 0.01757 239.99)",
};

function Blueprint() {
  const ids = useIds("paper", "glow", "celeste", "violet", "minor", "major", "ruler", "glows", "notes");
  return (
    <Scene id="blueprint">
      <defs>
        <linearGradient id={ids.paper} x1="60" y1="0" x2="220" y2="96" gradientUnits="userSpaceOnUse" spreadMethod="reflect">
          <stop stopColor={BP.bottom} />
          <stop offset="0.5" stopColor={BP.mid} />
          <stop offset="1" stopColor={BP.top} />
        </linearGradient>
        <radialGradient id={ids.glow} cx="0" cy="0" r="1" gradientTransform="translate(216 14) rotate(137) scale(120 84)" gradientUnits="userSpaceOnUse">
          <stop stopColor={BP.highlight} stopOpacity="0.4" />
          <stop offset="0.52" stopColor={BP.secondary} stopOpacity="0.16" />
          <stop offset="1" stopColor={BP.bottom} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.celeste} cx="0" cy="0" r="1" gradientTransform="translate(474 44) rotate(166) scale(156 92)" gradientUnits="userSpaceOnUse">
          <stop stopColor={BP.celesteHighlight} stopOpacity="0.34" />
          <stop offset="0.5" stopColor={BP.celesteSecondary} stopOpacity="0.18" />
          <stop offset="1" stopColor={BP.bottom} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.violet} cx="0" cy="0" r="1" gradientTransform="translate(704 18) rotate(145) scale(132 88)" gradientUnits="userSpaceOnUse">
          <stop stopColor={BP.violetHighlight} stopOpacity="0.3" />
          <stop offset="0.52" stopColor={BP.tertiary} stopOpacity="0.14" />
          <stop offset="1" stopColor={BP.bottom} stopOpacity="0" />
        </radialGradient>
        <pattern id={ids.minor} width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M8 0H0V8" stroke={BP.grid} strokeOpacity="0.14" strokeWidth="0.5" />
        </pattern>
        <pattern id={ids.major} width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V32" stroke={BP.grid} strokeOpacity="0.26" strokeWidth="0.6" />
        </pattern>
        <pattern id={ids.ruler} width="32" height="6" patternUnits="userSpaceOnUse">
          <path d="M4 0V2.5M12 0V2.5M20 0V4M28 0V2.5" stroke={BP.line} strokeOpacity="0.5" strokeWidth="0.5" />
        </pattern>
        <pattern id={ids.glows} width="768" height="96" patternUnits="userSpaceOnUse">
          <rect width="768" height="96" fill={`url(#${ids.glow})`} />
          <rect width="768" height="96" fill={`url(#${ids.celeste})`} />
          <rect width="768" height="96" fill={`url(#${ids.violet})`} />
        </pattern>
        <pattern id={ids.notes} width="768" height="96" patternUnits="userSpaceOnUse">
          <g stroke={BP.line} strokeLinecap="round" strokeOpacity="0.6" strokeWidth="0.7">
            <path d="M180 64H264" strokeDasharray="5 4" />
            <path d="M180 61V67M264 61V67" />
            <path d="M276 10V44" strokeDasharray="4 4" strokeOpacity="0.5" />
            <path d="M273 10H279M273 44H279" strokeOpacity="0.5" />
            <path d="M348 30H428" strokeDasharray="3.5 5" strokeOpacity="0.5" />
            <path d="M348 27V33M428 27V33" strokeOpacity="0.5" />
            <path d="M512 48V80" strokeDasharray="5 3" strokeOpacity="0.45" />
            <path d="M509 48H515M509 80H515" strokeOpacity="0.45" />
            <path d="M590 70H724" strokeDasharray="7 4" strokeOpacity="0.55" />
            <path d="M590 67V73M724 67V73" strokeOpacity="0.55" />
          </g>
          <g stroke={BP.line} strokeLinecap="round" strokeOpacity="0.55" strokeWidth="0.6">
            <path d="M34 60L38 64M38 60L34 64" />
            <path d="M228 26H234M231 23V29" />
            <path d="M143 51H149M146 48V54" />
            <path d="M316 16L322 22M322 16L316 22" />
            <path d="M468 70H476M472 66V74" />
            <path d="M558 28L564 34M564 28L558 34" />
            <path d="M742 44H750M746 40V48" />
          </g>
          <g stroke={BP.line} strokeOpacity="0.35" strokeWidth="0.6">
            <circle cx="196" cy="38" r="13" strokeDasharray="3.5 4" />
            <path d="M196 33V43M191 38H201" strokeOpacity="0.6" strokeWidth="0.4" />
            <circle cx="414" cy="64" r="10" strokeDasharray="2.5 3.5" />
            <path d="M414 60V68M410 64H418" strokeOpacity="0.6" strokeWidth="0.4" />
            <circle cx="648" cy="32" r="15" strokeDasharray="4 5" />
            <path d="M648 26V38M642 32H654" strokeOpacity="0.6" strokeWidth="0.4" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.paper})`} />
      <rect width="100%" height="96" fill={`url(#${ids.glows})`} />
      <rect width="100%" height="96" fill={`url(#${ids.minor})`} />
      <rect width="100%" height="96" fill={`url(#${ids.major})`} />
      <rect width="100%" height="6" fill={`url(#${ids.ruler})`} />
      <rect width="100%" height="96" fill={`url(#${ids.notes})`} />
    </Scene>
  );
}

// ---------------------------------------------------------------- Aurora

function Aurora() {
  const ids = useIds("sky", "band", "band2", "blur", "stars", "ribbons", "ridge");
  return (
    <Scene id="aurora">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.18 0.05 265)" />
          <stop offset="0.6" stopColor="oklch(0.22 0.06 230)" />
          <stop offset="1" stopColor="oklch(0.26 0.06 200)" />
        </linearGradient>
        <linearGradient id={ids.band} x1="0" y1="0" x2="480" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.82 0.19 155)" />
          <stop offset="0.45" stopColor="oklch(0.8 0.14 185)" />
          <stop offset="0.8" stopColor="oklch(0.7 0.17 290)" />
          <stop offset="1" stopColor="oklch(0.82 0.19 155)" />
        </linearGradient>
        <linearGradient id={ids.band2} x1="0" y1="0" x2="480" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.72 0.17 300)" />
          <stop offset="0.5" stopColor="oklch(0.85 0.16 160)" />
          <stop offset="1" stopColor="oklch(0.72 0.17 300)" />
        </linearGradient>
        <filter id={ids.blur} x="-40" y="-40" width="560" height="176" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <pattern id={ids.stars} width="288" height="96" patternUnits="userSpaceOnUse">
          <StarField fill="oklch(0.95 0.03 220)" sparkle="oklch(0.9 0.06 190)" />
        </pattern>
        <pattern id={ids.ribbons} width="480" height="96" patternUnits="userSpaceOnUse">
          <g filter={`url(#${ids.blur})`}>
            <path
              d="M0 44C60 22 120 58 180 36S300 14 360 40S440 52 480 44V58C440 66 400 54 360 54S240 30 180 50S60 40 0 58Z"
              fill={`url(#${ids.band})`}
              fillOpacity="0.55"
            />
            <path
              d="M0 26C80 40 140 10 220 24S360 44 420 22S470 20 480 26V32C460 28 430 30 400 36S300 50 220 32S80 46 0 32Z"
              fill={`url(#${ids.band2})`}
              fillOpacity="0.35"
            />
          </g>
          <g stroke="oklch(0.9 0.12 170)" strokeOpacity="0.18" strokeWidth="0.8">
            {[40, 96, 152, 208, 264, 320, 376, 432].map((x, index) => (
              <path key={x} d={`M${x} ${30 + (index % 3) * 6}V${58 + (index % 2) * 6}`} />
            ))}
          </g>
        </pattern>
        <pattern id={ids.ridge} width="480" height="96" patternUnits="userSpaceOnUse">
          <path d="M0 74L40 66L80 72L130 62L180 70L230 64L290 72L340 63L400 70L440 65L480 74V96H0Z" fill="oklch(0.3 0.05 210)" />
          <path d="M130 62L122 66L132 65ZM340 63L333 67L342 66Z" fill="oklch(0.85 0.03 210)" fillOpacity="0.5" />
          <path d="M0 82C80 76 160 86 250 79S400 78 480 82V96H0Z" fill="oklch(0.21 0.04 220)" />
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.stars})`} />
      <rect width="100%" height="96" fill={`url(#${ids.ribbons})`} />
      <rect width="100%" height="96" fill={`url(#${ids.ridge})`} />
    </Scene>
  );
}

// ---------------------------------------------------------------- Synthwave

function Synthwave() {
  const ids = useIds("sky", "sun", "sunMask", "ground", "glow", "tile", "stars");
  const vanishX = 200;
  const horizon = 62;
  return (
    <Scene id="synthwave">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2={horizon} gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.2 0.09 295)" />
          <stop offset="0.6" stopColor="oklch(0.36 0.17 330)" />
          <stop offset="1" stopColor="oklch(0.58 0.2 20)" />
        </linearGradient>
        <linearGradient id={ids.sun} x1="0" y1="16" x2="0" y2={horizon} gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.92 0.16 95)" />
          <stop offset="1" stopColor="oklch(0.66 0.25 0)" />
        </linearGradient>
        <mask id={ids.sunMask} maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="96">
          <rect width="400" height="96" fill="white" />
          {[44, 50, 55, 59].map((y, index) => (
            <rect key={y} x="0" y={y} width="400" height={1 + index * 0.6} fill="black" />
          ))}
        </mask>
        <linearGradient id={ids.ground} x1="0" y1={horizon} x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.22 0.1 300)" />
          <stop offset="1" stopColor="oklch(0.14 0.05 285)" />
        </linearGradient>
        <radialGradient id={ids.glow} cx="0" cy="0" r="1" gradientTransform={`translate(${vanishX} ${horizon}) scale(150 28)`} gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.7 0.25 350)" stopOpacity="0.55" />
          <stop offset="1" stopColor="oklch(0.7 0.25 350)" stopOpacity="0" />
        </radialGradient>
        <pattern id={ids.stars} width="288" height="96" patternUnits="userSpaceOnUse">
          <StarField fill="oklch(0.95 0.04 320)" sparkle="oklch(0.9 0.08 330)" />
        </pattern>
        <pattern id={ids.tile} width="400" height="96" patternUnits="userSpaceOnUse">
          <rect y={horizon} width="400" height={96 - horizon} fill={`url(#${ids.ground})`} />
          <circle cx={vanishX} cy="40" r="24" fill={`url(#${ids.sun})`} mask={`url(#${ids.sunMask})`} />
          <rect y={horizon - 30} width="400" height="60" fill={`url(#${ids.glow})`} />
          <g stroke="oklch(0.75 0.24 340)" strokeWidth="0.6" strokeOpacity="0.8">
            <path d={`M0 ${horizon}H400`} strokeWidth="0.9" />
            {[66, 71, 78, 88].map((y) => (
              <path key={y} d={`M0 ${y}H400`} />
            ))}
            {Array.from({ length: 21 }, (_, index) => {
              const bottomX = vanishX + (index - 10) * 70;
              return <path key={index} d={`M${vanishX + (index - 10) * 6} ${horizon}L${bottomX} 96`} />;
            })}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height={horizon} fill={`url(#${ids.sky})`} />
      <rect width="100%" height={horizon - 20} fill={`url(#${ids.stars})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

// ---------------------------------------------------------------- Moonlit peaks

function Peaks() {
  const ids = useIds("sky", "moonGlow", "stars", "tile");
  return (
    <Scene id="peaks">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.2 0.05 260)" />
          <stop offset="1" stopColor="oklch(0.36 0.07 250)" />
        </linearGradient>
        <radialGradient id={ids.moonGlow} cx="0" cy="0" r="1" gradientTransform="translate(236 24) scale(48)" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.95 0.03 90)" stopOpacity="0.4" />
          <stop offset="1" stopColor="oklch(0.95 0.03 90)" stopOpacity="0" />
        </radialGradient>
        <pattern id={ids.stars} width="288" height="96" patternUnits="userSpaceOnUse">
          <StarField fill="oklch(0.95 0.02 250)" sparkle="oklch(0.92 0.04 90)" />
        </pattern>
        <pattern id={ids.tile} width="320" height="96" patternUnits="userSpaceOnUse">
          <rect width="320" height="96" fill={`url(#${ids.moonGlow})`} />
          <circle cx="236" cy="24" r="9" fill="oklch(0.96 0.03 90)" />
          <circle cx="232" cy="21" r="1.6" fill="oklch(0.88 0.03 90)" />
          <circle cx="239" cy="28" r="1.1" fill="oklch(0.88 0.03 90)" />
          <path
            d="M0 58L26 42L44 52L70 30L96 50L120 40L150 56L178 34L204 48L236 28L262 46L290 38L320 58V96H0Z"
            fill="oklch(0.36 0.06 255)"
          />
          <path d="M70 30L62 35L70 34L76 38ZM178 34L171 39L179 38ZM236 28L228 34L237 33L244 37Z" fill="oklch(0.85 0.03 250)" fillOpacity="0.55" />
          <path
            d="M0 70L30 58L58 68L88 52L118 66L150 56L186 70L214 58L246 68L280 54L320 70V96H0Z"
            fill="oklch(0.28 0.05 258)"
          />
          <path
            d="M0 82L22 76L48 84L80 72L112 82L146 76L180 86L212 74L250 84L284 76L320 82V96H0Z"
            fill="oklch(0.2 0.04 262)"
          />
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="60" fill={`url(#${ids.stars})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

// ---------------------------------------------------------------- Deep sea

function DeepSea() {
  const ids = useIds("water", "ray", "blur", "tile");
  return (
    <Scene id="deep-sea">
      <defs>
        <linearGradient id={ids.water} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.45 0.09 210)" />
          <stop offset="0.55" stopColor="oklch(0.3 0.08 230)" />
          <stop offset="1" stopColor="oklch(0.18 0.05 250)" />
        </linearGradient>
        <linearGradient id={ids.ray} x1="0" y1="0" x2="0" y2="90" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.95 0.06 190)" stopOpacity="0.4" />
          <stop offset="1" stopColor="oklch(0.95 0.06 190)" stopOpacity="0" />
        </linearGradient>
        <filter id={ids.blur} x="-30" y="-30" width="420" height="156" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
        <pattern id={ids.tile} width="360" height="96" patternUnits="userSpaceOnUse">
          <g filter={`url(#${ids.blur})`} fill={`url(#${ids.ray})`}>
            <path d="M40 0H62L96 90H58Z" />
            <path d="M120 0H132L150 80H128Z" fillOpacity="0.7" />
            <path d="M196 0H224L268 92H218Z" />
            <path d="M300 0H310L326 76H306Z" fillOpacity="0.6" />
          </g>
          <path
            d="M0 4C30 1 60 7 90 4S150 1 180 4S240 7 270 4S330 1 360 4"
            stroke="oklch(0.92 0.06 190)"
            strokeOpacity="0.35"
            strokeWidth="0.8"
          />
          <g stroke="oklch(0.9 0.06 200)" strokeOpacity="0.55" strokeWidth="0.5">
            {[
              [30, 70, 1.6], [36, 58, 1], [33, 48, 0.7], [170, 80, 2], [176, 66, 1.2],
              [172, 54, 0.8], [250, 60, 1.3], [254, 46, 0.8], [330, 78, 1.8], [326, 64, 1],
            ].map(([cx, cy, r]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
            ))}
          </g>
          <g fill="oklch(0.85 0.1 190)" fillOpacity="0.35">
            {[[90, 40], [140, 72], [214, 30], [290, 84], [12, 26]].map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="0.5" />
            ))}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.water})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

// Deterministic scatter so the art is identical on every render.
function scatter(seed: number, count: number, width: number, height: number) {
  let state = seed;
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => ({
    x: next() * width,
    y: next() * height,
    r: 0.25 + next() * 0.5,
    o: 0.3 + next() * 0.6,
    t: next(),
  }));
}

function Dots({ dots, fill }: { dots: ReturnType<typeof scatter>; fill: string }) {
  return (
    <g fill={fill}>
      {dots.map((dot, index) => (
        <circle key={index} cx={dot.x} cy={dot.y} r={dot.r} fillOpacity={dot.o} />
      ))}
    </g>
  );
}

// ---------------------------------------------------------------- Galaxy

const GALAXY_STARS = scatter(7, 140, 520, 96);

function Galaxy() {
  const ids = useIds("space", "disk", "arms", "core", "nebula", "nebula2", "soft", "tile");
  return (
    <Scene id="galaxy">
      <defs>
        <linearGradient id={ids.space} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.12 0.03 285)" />
          <stop offset="1" stopColor="oklch(0.18 0.05 280)" />
        </linearGradient>
        <radialGradient id={ids.disk}>
          <stop stopColor="oklch(0.8 0.12 300)" stopOpacity="0.7" />
          <stop offset="0.6" stopColor="oklch(0.55 0.18 285)" stopOpacity="0.35" />
          <stop offset="1" stopColor="oklch(0.4 0.15 270)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.arms}>
          <stop stopColor="oklch(0.85 0.1 350)" stopOpacity="0.6" />
          <stop offset="1" stopColor="oklch(0.6 0.2 340)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.core}>
          <stop stopColor="oklch(0.99 0.03 90)" />
          <stop offset="0.5" stopColor="oklch(0.9 0.08 70)" stopOpacity="0.7" />
          <stop offset="1" stopColor="oklch(0.8 0.1 50)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.nebula}>
          <stop stopColor="oklch(0.65 0.16 210)" stopOpacity="0.45" />
          <stop offset="1" stopColor="oklch(0.5 0.15 230)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.nebula2}>
          <stop stopColor="oklch(0.6 0.2 350)" stopOpacity="0.35" />
          <stop offset="1" stopColor="oklch(0.5 0.2 330)" stopOpacity="0" />
        </radialGradient>
        <filter id={ids.soft} x="-40" y="-40" width="600" height="176" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="2" />
        </filter>
        <pattern id={ids.tile} width="520" height="96" patternUnits="userSpaceOnUse">
          <ellipse cx="90" cy="70" rx="80" ry="30" fill={`url(#${ids.nebula})`} />
          <ellipse cx="420" cy="20" rx="70" ry="26" fill={`url(#${ids.nebula2})`} />
          <Dots dots={GALAXY_STARS} fill="oklch(0.97 0.02 260)" />
          <g transform="translate(-100 -6) rotate(-18 300 42) scale(1.25) translate(-60 -8)" filter={`url(#${ids.soft})`}>
            <ellipse cx="300" cy="42" rx="78" ry="20" fill={`url(#${ids.disk})`} />
            <ellipse cx="300" cy="42" rx="52" ry="11" fill={`url(#${ids.arms})`} />
            <ellipse cx="298" cy="45" rx="46" ry="2" fill="oklch(0.15 0.04 285)" fillOpacity="0.55" />
            <ellipse cx="300" cy="42" rx="13" ry="7" fill={`url(#${ids.core})`} />
          </g>
          <g stroke="oklch(0.97 0.03 260)" strokeLinecap="round" strokeWidth="0.6" strokeOpacity="0.8">
            <path d="M40 18H46M43 15V21" />
            <path d="M200 76H205M202.5 73.5V78.5" />
            <path d="M470 60H476M473 57V63" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.space})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

// ---------------------------------------------------------------- Dunes

function Dunes() {
  const ids = useIds("sky", "sun", "tile");
  return (
    <Scene id="dunes">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.32 0.09 30)" />
          <stop offset="0.55" stopColor="oklch(0.6 0.15 45)" />
          <stop offset="1" stopColor="oklch(0.8 0.12 75)" />
        </linearGradient>
        <radialGradient id={ids.sun} cx="0" cy="0" r="1" gradientTransform="translate(210 42) scale(80 44)" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.97 0.08 95)" stopOpacity="0.9" />
          <stop offset="0.2" stopColor="oklch(0.9 0.13 80)" stopOpacity="0.6" />
          <stop offset="1" stopColor="oklch(0.8 0.15 60)" stopOpacity="0" />
        </radialGradient>
        <pattern id={ids.tile} width="400" height="96" patternUnits="userSpaceOnUse">
          <rect width="400" height="96" fill={`url(#${ids.sun})`} />
          <circle cx="210" cy="42" r="11" fill="oklch(0.97 0.07 95)" />
          <g transform="translate(0 -12)">
            <path d="M0 66C60 52 120 70 180 60S300 50 400 66V96H0Z" fill="oklch(0.58 0.13 50)" />
            <path d="M0 76C50 70 110 82 170 72S310 64 400 76V96H0Z" fill="oklch(0.46 0.12 40)" />
            <path d="M0 86C70 80 140 92 220 82S340 80 400 86V96H0Z" fill="oklch(0.34 0.09 32)" />
            <path d="M170 72C200 76 240 74 270 69" stroke="oklch(0.75 0.12 65)" strokeOpacity="0.5" strokeWidth="0.6" />
            <rect y="96" width="400" height="12" fill="oklch(0.34 0.09 32)" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

// ---------------------------------------------------------------- Fireflies

const FIREFLIES = scatter(53, 22, 340, 70);
const BLADES = scatter(59, 60, 340, 1);

function Fireflies() {
  const ids = useIds("sky", "glow", "blur", "tile");
  return (
    <Scene id="fireflies">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.17 0.04 240)" />
          <stop offset="1" stopColor="oklch(0.25 0.06 170)" />
        </linearGradient>
        <filter id={ids.blur} x="-20" y="-20" width="380" height="136" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
        <pattern id={ids.tile} width="340" height="96" patternUnits="userSpaceOnUse">
          <g filter={`url(#${ids.blur})`} fill="oklch(0.92 0.18 115)">
            {FIREFLIES.map((fly, index) => (
              <circle key={index} cx={fly.x} cy={fly.y - 4} r={1.6 + fly.r * 2} fillOpacity={fly.o * 0.7} />
            ))}
          </g>
          <g fill="oklch(0.98 0.12 110)">
            {FIREFLIES.map((fly, index) => (
              <circle key={index} cx={fly.x} cy={fly.y - 4} r={0.6 + fly.r * 0.4} />
            ))}
          </g>
          <g transform="translate(0 -22)">
            <path d="M0 80C80 74 160 82 240 76S320 78 340 80V118H0Z" fill="oklch(0.16 0.04 165)" />
            <g stroke="oklch(0.16 0.04 165)" strokeWidth="1.1" strokeLinecap="round">
              {BLADES.map((blade, index) => (
                <path
                  key={index}
                  d={`M${blade.x} 84Q${blade.x + (blade.t - 0.5) * 6} ${76 - blade.o * 6} ${blade.x + (blade.t - 0.5) * 10} ${70 - blade.o * 12}`}
                />
              ))}
            </g>
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

// ---------------------------------------------------------------- Terminal rain

const GLYPHS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄ0123456789";
const RAIN = scatter(67, 30, 1, 1).map((column, index) => ({
  x: 4 + index * 10,
  head: 20 + Math.round(column.y * 70),
  length: 5 + Math.round(column.t * 8),
  seed: Math.round(column.x * 1000),
}));

function Rain() {
  const ids = useIds("ground", "tile", "quiet");
  return (
    <Scene id="rain">
      <defs>
        <linearGradient id={ids.ground} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.16 0.03 160)" />
          <stop offset="1" stopColor="oklch(0.11 0.02 165)" />
        </linearGradient>
        <pattern id={ids.tile} width="300" height="96" patternUnits="userSpaceOnUse">
          <g fontFamily="ui-monospace, Menlo, monospace" fontSize="7" textAnchor="middle">
            {RAIN.map((column) =>
              Array.from({ length: column.length }, (_, step) => {
                const y = column.head - step * 7.5;
                if (y < -4) return null;
                const glyph = GLYPHS[(column.seed + step * 7) % GLYPHS.length];
                return (
                  <text
                    key={`${column.x}-${step}`}
                    x={column.x}
                    y={y}
                    fill={step === 0 ? "oklch(0.97 0.08 150)" : "oklch(0.78 0.2 150)"}
                    fillOpacity={step === 0 ? 1 : Math.max(0.08, 0.75 - step * 0.08)}
                  >
                    {glyph}
                  </text>
                );
              }),
            )}
          </g>
        </pattern>
        <linearGradient id={ids.quiet} x1="0" y1="0" x2="120" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.14 0.03 160)" stopOpacity="0.9" />
          <stop offset="1" stopColor="oklch(0.14 0.03 160)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.ground})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
      <rect width="120" height="96" fill={`url(#${ids.quiet})`} />
    </Scene>
  );
}

// ---------------------------------------------------------------- Daylight

function Cloud({ x, y, scale = 1, opacity = 0.95 }: { x: number; y: number; scale?: number; opacity?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill="white" fillOpacity={opacity}>
      <ellipse cx="0" cy="0" rx="22" ry="6" />
      <circle cx="-9" cy="-4" r="7" />
      <circle cx="3" cy="-7" r="9" />
      <circle cx="13" cy="-3" r="6" />
    </g>
  );
}

const MEADOW_FLOWERS = scatter(83, 46, 380, 1);

function Meadow() {
  const ids = useIds("sky", "sun", "tile");
  const flowerColors = ["white", "oklch(0.92 0.15 95)", "oklch(0.8 0.12 350)", "oklch(0.75 0.12 280)"];
  return (
    <Scene id="meadow">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.72 0.12 235)" />
          <stop offset="1" stopColor="oklch(0.9 0.05 210)" />
        </linearGradient>
        <radialGradient id={ids.sun} cx="0" cy="0" r="1" gradientTransform="translate(80 10) scale(70 46)" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.99 0.06 95)" stopOpacity="0.9" />
          <stop offset="1" stopColor="oklch(0.99 0.06 95)" stopOpacity="0" />
        </radialGradient>
        <pattern id={ids.tile} width="380" height="96" patternUnits="userSpaceOnUse">
          <rect width="380" height="96" fill={`url(#${ids.sun})`} />
          <Cloud x={240} y={22} scale={0.7} opacity={0.85} />
          <g transform="translate(0 -16)">
            <path d="M0 62C60 48 120 50 190 60S320 50 380 62V112H0Z" fill="oklch(0.75 0.13 140)" />
            <path d="M0 74C70 64 150 82 230 70S340 66 380 74V112H0Z" fill="oklch(0.6 0.14 140)" />
            <path d="M0 82C80 76 160 88 250 80S350 78 380 82V112H0Z" fill="oklch(0.46 0.12 145)" />
            {MEADOW_FLOWERS.map((flower, index) => (
              <circle
                key={index}
                cx={flower.x}
                cy={78 + flower.t * 6}
                r={0.7 + flower.r * 0.6}
                fill={flowerColors[index % flowerColors.length]}
                fillOpacity={0.9}
              />
            ))}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

const BEACH_GLINTS = scatter(97, 26, 400, 1);

function Beach() {
  const ids = useIds("sky", "sea", "sand", "tile");
  return (
    <Scene id="beach">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="52" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.7 0.11 230)" />
          <stop offset="1" stopColor="oklch(0.9 0.04 210)" />
        </linearGradient>
        <linearGradient id={ids.sea} x1="0" y1="50" x2="0" y2="76" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.6 0.11 220)" />
          <stop offset="1" stopColor="oklch(0.76 0.12 190)" />
        </linearGradient>
        <linearGradient id={ids.sand} x1="0" y1="72" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.88 0.05 85)" />
          <stop offset="1" stopColor="oklch(0.66 0.07 72)" />
        </linearGradient>
        <pattern id={ids.tile} width="400" height="96" patternUnits="userSpaceOnUse">
          <Cloud x={90} y={22} scale={0.6} opacity={0.85} />
          <Cloud x={300} y={34} scale={0.8} opacity={0.9} />
          <g transform="translate(0 -14)">
            <rect y="50" width="400" height="30" fill={`url(#${ids.sea})`} />
            <g stroke="white" strokeLinecap="round" strokeWidth="0.6">
              {BEACH_GLINTS.map((glint, index) => (
                <path key={index} d={`M${glint.x} ${53 + glint.t * 18}h${2 + glint.r * 4}`} strokeOpacity={glint.o * 0.8} />
              ))}
            </g>
            <path d="M0 76C40 72 80 78 130 74S230 70 280 75S360 78 400 76V96H0Z" fill={`url(#${ids.sand})`} />
            <path d="M0 76C40 72 80 78 130 74S230 70 280 75S360 78 400 76" stroke="white" strokeOpacity="0.85" strokeWidth="1.2" />
            <path d="M0 84C60 80 120 86 200 82S330 80 400 84V96H0Z" fill="oklch(0.5 0.07 72)" />
            <g stroke="oklch(0.46 0.08 120)" strokeWidth="0.8" strokeLinecap="round">
              {BEACH_GLINTS.map((blade, index) => (
                <path key={index} d={`M${blade.x} 86q${(blade.t - 0.5) * 4} -4 ${(blade.t - 0.5) * 6} ${-5 - blade.o * 4}`} />
              ))}
            </g>
            <rect y="96" width="400" height="20" fill="oklch(0.5 0.07 72)" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="40" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

function Sunrise() {
  const ids = useIds("sky", "sun", "rays", "tile");
  const sunX = 220;
  return (
    <Scene id="sunrise">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.78 0.07 245)" />
          <stop offset="0.55" stopColor="oklch(0.88 0.06 30)" />
          <stop offset="1" stopColor="oklch(0.92 0.09 80)" />
        </linearGradient>
        <radialGradient id={ids.sun} cx="0" cy="0" r="1" gradientTransform={`translate(${sunX} 64) scale(110 60)`} gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.99 0.08 95)" />
          <stop offset="0.15" stopColor="oklch(0.95 0.12 80)" stopOpacity="0.8" />
          <stop offset="1" stopColor="oklch(0.92 0.1 60)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={ids.rays} x1="0" y1="64" x2="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity="0.45" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <pattern id={ids.tile} width="440" height="96" patternUnits="userSpaceOnUse">
          <rect width="440" height="96" fill={`url(#${ids.sun})`} />
          <g fill={`url(#${ids.rays})`}>
            {[-60, -38, -18, 0, 18, 38, 60].map((angle) => (
              <path key={angle} d={`M${sunX} 64L${sunX - 4} 0H${sunX + 4}Z`} transform={`rotate(${angle} ${sunX} 64)`} />
            ))}
          </g>
          <circle cx={sunX} cy="64" r="12" fill="oklch(0.99 0.07 95)" />
          <path d="M0 68C80 60 150 72 230 66S370 60 440 68V96H0Z" fill="oklch(0.74 0.06 300)" />
          <path d="M0 77C90 72 170 81 260 75S390 74 440 77V96H0Z" fill="oklch(0.6 0.07 296)" />
          <path d="M0 85C70 81 160 89 250 83S380 83 440 85V96H0Z" fill="oklch(0.46 0.07 292)" />
          <g stroke="oklch(0.4 0.04 280)" strokeWidth="0.7" strokeLinecap="round" fill="none">
            <path d="M80 30q3-3 6 0q3-3 6 0" />
            <path d="M98 22q2-2 4 0q2-2 4 0" />
            <path d="M330 40q2.5-2.5 5 0q2.5-2.5 5 0" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

function Alpine() {
  const ids = useIds("sky", "rock", "tile");
  return (
    <Scene id="alpine">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.62 0.14 248)" />
          <stop offset="1" stopColor="oklch(0.86 0.06 225)" />
        </linearGradient>
        <linearGradient id={ids.rock} x1="0" y1="20" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.7 0.04 250)" />
          <stop offset="1" stopColor="oklch(0.55 0.05 250)" />
        </linearGradient>
        <pattern id={ids.tile} width="360" height="96" patternUnits="userSpaceOnUse">
          <Cloud x={300} y={20} scale={0.6} opacity={0.85} />
          <path d="M0 70L50 36L80 52L130 18L180 56L220 34L270 60L320 30L360 70V96H0Z" fill={`url(#${ids.rock})`} />
          <g fill="white">
            <path d="M50 36L40 43L48 42L54 46L60 40Z" />
            <path d="M130 18L116 30L126 28L132 34L138 27L146 30Z" />
            <path d="M220 34L212 40L220 39L226 42Z" />
            <path d="M320 30L308 39L318 37L324 42L330 36Z" />
          </g>
          <path d="M0 80C60 72 120 78 180 74S300 70 360 80V96H0Z" fill="oklch(0.62 0.08 160)" />
          <g fill="oklch(0.38 0.07 160)">
            {Array.from({ length: 30 }, (_, index) => {
              const x = index * 12 + 4;
              const h = 10 + ((index * 7) % 6);
              return <path key={index} d={`M${x} ${96 - h - 4}L${x - 4} 96H${x + 4}Z`} />;
            })}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

// ---------------------------------------------------------------- Calm
// Quiet scenes. Each one steps darker in layers through the band where
// the header art fades out, and ends on the color its trail starts with.

function pines(seed: number, count: number, width: number, base: number, min: number, max: number) {
  return scatter(seed, count, 1, 1)
    .map((tree, index) => {
      const x = ((index + tree.t * 0.6) / count) * width;
      const h = min + tree.y * (max - min);
      const w = h * 0.32;
      return `M${x.toFixed(1)} ${(base - h).toFixed(1)}L${(x - w).toFixed(1)} ${base}H${(x + w).toFixed(1)}Z`;
    })
    .join("");
}

const SNOW = scatter(113, 70, 360, 96);

function Snowfall() {
  const ids = useIds("sky", "moon", "tile");
  return (
    <Scene id="snowfall">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.28 0.06 255)" />
          <stop offset="1" stopColor="oklch(0.5 0.06 240)" />
        </linearGradient>
        <radialGradient id={ids.moon} cx="0" cy="0" r="1" gradientTransform="translate(250 18) scale(70 40)" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.92 0.03 240)" stopOpacity="0.35" />
          <stop offset="1" stopColor="oklch(0.92 0.03 240)" stopOpacity="0" />
        </radialGradient>
        <pattern id={ids.tile} width="360" height="96" patternUnits="userSpaceOnUse">
          <rect width="360" height="96" fill={`url(#${ids.moon})`} />
          <path d="M0 56L40 44L80 52L130 38L170 50L220 42L270 52L320 40L360 56V96H0Z" fill="oklch(0.46 0.04 245)" />
          <path d="M130 38L120 43L131 42L138 45ZM320 40L311 45L321 44ZM40 44L33 48L42 47Z" fill="oklch(0.9 0.02 240)" fillOpacity="0.7" />
          <path d={`${pines(127, 22, 360, 66, 7, 13)}M0 66H360V96H0Z`} fill="oklch(0.37 0.05 242)" />
          <path d={`${pines(131, 14, 360, 78, 12, 20)}M0 78H360V96H0Z`} fill="oklch(0.28 0.05 246)" />
          <path d={`${pines(137, 9, 360, 90, 18, 28)}M0 90H360V96H0Z`} fill="oklch(0.2 0.04 250)" />
          <g fill="oklch(0.97 0.01 240)">
            {SNOW.map((flake, index) => (
              <circle key={index} cx={flake.x} cy={flake.y} r={(0.35 + flake.r * 0.7).toFixed(2)} fillOpacity={(0.35 + flake.o * 0.55).toFixed(2)} />
            ))}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="70" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

const PETALS = scatter(149, 18, 400, 60);
const BLOSSOMS = [
  [18, 6, 1.3], [30, 12, 1], [44, 8, 1.2], [58, 16, 0.9], [70, 10, 1.1], [84, 20, 0.8], [96, 14, 1],
  [26, 22, 0.8], [52, 26, 0.7], [110, 22, 0.8], [124, 28, 0.7],
  [268, 4, 1.1], [284, 10, 1], [300, 6, 1.2], [316, 14, 0.9], [330, 9, 1], [346, 18, 0.8], [292, 20, 0.8],
] as const;

function Blossom({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {[0, 72, 144, 216, 288].map((angle) => (
        <ellipse key={angle} cx="0" cy="-2.2" rx="1.6" ry="2.3" transform={`rotate(${angle})`} fill="oklch(0.9 0.06 350)" />
      ))}
      <circle r="0.9" fill="oklch(0.78 0.12 10)" />
    </g>
  );
}

function Sakura() {
  const ids = useIds("sky", "tile");
  return (
    <Scene id="sakura">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.85 0.04 250)" />
          <stop offset="1" stopColor="oklch(0.93 0.04 20)" />
        </linearGradient>
        <pattern id={ids.tile} width="400" height="96" patternUnits="userSpaceOnUse">
          <path d="M0 58C70 50 140 56 210 52S340 48 400 58V96H0Z" fill="oklch(0.82 0.05 350)" />
          <path d="M0 66C80 58 160 68 250 62S360 60 400 66V96H0Z" fill="oklch(0.69 0.07 350)" />
          <path d="M0 75C70 70 150 79 230 73S350 71 400 75V96H0Z" fill="oklch(0.55 0.08 352)" />
          <path d="M0 84C90 80 170 88 260 82S370 82 400 84V96H0Z" fill="oklch(0.42 0.07 355)" />
          <g fill="none" stroke="oklch(0.36 0.04 30)" strokeLinecap="round">
            <path d="M-4 0C20 6 50 6 80 12S110 22 128 28" strokeWidth="1.4" />
            <path d="M40 7C44 14 50 20 56 26" strokeWidth="0.8" />
            <path d="M80 12C88 8 96 10 104 14" strokeWidth="0.8" />
            <path d="M404 0C380 6 350 4 320 10S300 18 288 22" strokeWidth="1.4" />
            <path d="M336 7C334 12 336 16 344 20" strokeWidth="0.8" />
          </g>
          {BLOSSOMS.map(([x, y, s]) => (
            <Blossom key={`${x}-${y}`} x={x} y={y} s={s} />
          ))}
          <g fill="oklch(0.88 0.07 350)">
            {PETALS.map((petal, index) => (
              <ellipse
                key={index}
                cx={petal.x}
                cy={petal.y}
                rx="1.1"
                ry="0.6"
                transform={`rotate(${Math.round(petal.t * 180)} ${petal.x} ${petal.y})`}
                fillOpacity={(0.5 + petal.o * 0.4).toFixed(2)}
              />
            ))}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="62" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

// ---------------------------------------------------------------- Extended
// The rest of the sidebar below the header art. No tiles: each scene continues
// as a few soft pools of its own colors that never repeat, a wash of the
// header's color running off the top, and (for night scenes) a scatter of
// single stars. Alphas are tiny so sidebar rows stay easy to read.

type Oklch = string;

const wash = (color: Oklch, alpha: number) =>
  `linear-gradient(to bottom, oklch(${color} / ${alpha}), transparent 35%)`;

const pool = (x: number, y: number, color: Oklch, alpha: number, size = "70% 30%") =>
  `radial-gradient(ellipse ${size} at ${x}% ${y}%, oklch(${color} / ${alpha}), transparent)`;

const ground = (color: Oklch, alpha: number) => pool(50, 105, color, alpha, "130% 30%");

const STAR_POINTS = [
  [12, 22], [78, 28], [44, 36], [88, 47], [22, 55], [64, 61], [8, 72], [52, 79], [83, 86], [33, 93],
] as const;

const stars = (color: Oklch, alpha: number, points: readonly (readonly [number, number])[] = STAR_POINTS) =>
  points.map(([x, y]) => `radial-gradient(circle at ${x}% ${y}%, oklch(${color} / ${alpha}) 0 0.8px, transparent 1.4px)`);

const glows = (color: Oklch, alpha: number, points: readonly (readonly [number, number])[]) =>
  points.map(([x, y]) => `radial-gradient(circle at ${x}% ${y}%, oklch(${color} / ${alpha}) 0 1px, transparent 9px)`);

// Each wash starts on the color the header art fades into (its ground), as
// Golden Dunes does, so the art lands on its own color instead of a seam.
const TRAILS: Record<Exclude<BackdropId, "none">, string[]> = {
  nightly: [
    wash("0.38 0.13 277", 0.35),
    pool(85, 30, "0.6 0.18 277", 0.1),
    pool(10, 70, "0.63 0.21 306", 0.08),
    ...stars("0.94 0.03 273", 0.45),
  ],
  blueprint: [
    wash("0.42 0.15 262", 0.38),
    pool(15, 40, "0.83 0.126 211", 0.07),
    pool(90, 75, "0.68 0.17 275", 0.08),
    ...stars("0.96 0.03 218", 0.3, STAR_POINTS.slice(0, 5)),
  ],
  meadow: [wash("0.46 0.12 145", 0.35), pool(20, 40, "0.99 0.06 95", 0.06), ground("0.6 0.14 140", 0.14)],
  beach: [wash("0.5 0.07 72", 0.35), pool(80, 40, "0.76 0.12 190", 0.08), ground("0.6 0.11 220", 0.14)],
  sunrise: [wash("0.46 0.07 292", 0.35), pool(80, 40, "0.95 0.12 80", 0.08), ground("0.6 0.07 296", 0.14)],
  alpine: [wash("0.38 0.07 160", 0.35), pool(85, 40, "0.86 0.06 225", 0.07), ground("0.62 0.08 160", 0.12)],
  aurora: [
    wash("0.21 0.04 220", 0.4),
    pool(30, 35, "0.82 0.19 155", 0.09, "90% 10%"),
    pool(70, 65, "0.72 0.17 300", 0.08, "90% 9%"),
    ...stars("0.95 0.03 220", 0.4),
  ],
  galaxy: [
    wash("0.18 0.05 280", 0.4),
    pool(20, 40, "0.65 0.16 210", 0.09),
    pool(85, 70, "0.6 0.2 350", 0.08),
    ...stars("0.97 0.02 260", 0.5),
    ...stars("0.97 0.02 260", 0.3, [[30, 14], [60, 44], [92, 66], [16, 86], [70, 97]]),
  ],
  synthwave: [
    wash("0.18 0.08 292", 0.4),
    pool(50, 4, "0.7 0.25 350", 0.1, "90% 8%"),
    ground("0.7 0.25 350", 0.1),
    ...stars("0.95 0.04 320", 0.35, STAR_POINTS.slice(0, 4)),
  ],
  peaks: [
    wash("0.2 0.04 262", 0.4),
    pool(80, 25, "0.95 0.03 90", 0.05),
    ground("0.36 0.07 250", 0.12),
    ...stars("0.95 0.02 250", 0.4),
  ],
  dunes: [wash("0.34 0.09 32", 0.35), pool(80, 40, "0.8 0.12 75", 0.08), ground("0.46 0.12 40", 0.14)],
  fireflies: [
    wash("0.16 0.04 165", 0.4),
    ground("0.25 0.06 170", 0.14),
    ...glows("0.92 0.18 115", 0.35, [[18, 30], [74, 42], [40, 58], [86, 71], [12, 84], [58, 92]]),
  ],
  "deep-sea": [
    wash("0.18 0.05 250", 0.4),
    pool(30, 20, "0.95 0.06 190", 0.05, "30% 50%"),
    pool(80, 60, "0.45 0.09 210", 0.08),
    ...stars("0.9 0.06 200", 0.3, STAR_POINTS.slice(3)),
  ],
  snowfall: [
    wash("0.2 0.04 250", 0.4),
    pool(75, 30, "0.92 0.03 240", 0.05),
    ground("0.37 0.05 242", 0.12),
    ...stars("0.97 0.01 240", 0.5),
  ],
  sakura: [wash("0.42 0.07 355", 0.35), pool(80, 35, "0.93 0.04 20", 0.06), ground("0.55 0.08 352", 0.14)],
  rain: [
    wash("0.12 0.02 165", 0.4),
    pool(20, 40, "0.78 0.2 150", 0.05, "25% 60%"),
    pool(75, 75, "0.78 0.2 150", 0.04, "25% 60%"),
  ],
  eclipse: [wash("0.2 0.05 272", 0.4), pool(60, 30, "0.75 0.12 280", 0.08), ...stars("0.95 0.02 270", 0.4)],
  orbit: [
    wash("0.16 0.04 250", 0.4),
    pool(80, 30, "0.78 0.14 220", 0.08),
    pool(20, 75, "0.42 0.1 230", 0.06),
    ...stars("0.95 0.02 250", 0.35),
  ],
  skyline: [wash("0.14 0.04 290", 0.4), pool(70, 30, "0.55 0.18 350", 0.08), pool(20, 80, "0.85 0.12 200", 0.04)],
  "cloud-sea": [wash("0.42 0.1 300", 0.35), pool(75, 35, "0.85 0.1 60", 0.06), ground("0.5 0.1 295", 0.12)],
  ink: [wash("0.4 0.01 250", 0.35), pool(65, 25, "0.6 0.19 30", 0.04), ground("0.42 0.012 250", 0.1)],
};

export function trailBackground(id: Exclude<BackdropId, "none">): string {
  return TRAILS[id].join(", ");
}

export function BackdropArt({ id }: { id: Exclude<BackdropId, "none"> }) {
  switch (id) {
    case "nightly":
      return <NightSky id="nightly" p={NIGHTLY} />;
    case "blueprint":
      return <Blueprint />;
    case "meadow":
      return <Meadow />;
    case "beach":
      return <Beach />;
    case "sunrise":
      return <Sunrise />;
    case "alpine":
      return <Alpine />;
    case "aurora":
      return <Aurora />;
    case "galaxy":
      return <Galaxy />;
    case "synthwave":
      return <Synthwave />;
    case "peaks":
      return <Peaks />;
    case "dunes":
      return <Dunes />;
    case "fireflies":
      return <Fireflies />;
    case "deep-sea":
      return <DeepSea />;
    case "snowfall":
      return <Snowfall />;
    case "sakura":
      return <Sakura />;
    case "rain":
      return <Rain />;
    case "eclipse":
      return <Eclipse />;
    case "orbit":
      return <Orbit />;
    case "skyline":
      return <Skyline />;
    case "cloud-sea":
      return <CloudSea />;
    case "ink":
      return <InkMountains />;
  }
}

// ---------------------------------------------------------------- Newer scenes

const ECLIPSE_STARS = scatter(211, 60, 420, 60);

function Eclipse() {
  const ids = useIds("sky", "halo", "corona", "bead", "tile");
  return (
    <Scene id="eclipse">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.13 0.03 270)" />
          <stop offset="1" stopColor="oklch(0.22 0.06 275)" />
        </linearGradient>
        <radialGradient id={ids.halo} cx="0" cy="0" r="1" gradientTransform="translate(230 36) scale(90 54)" gradientUnits="userSpaceOnUse">
          <stop offset="0.18" stopColor="oklch(0.75 0.12 280)" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="oklch(0.5 0.16 278)" stopOpacity="0.22" />
          <stop offset="1" stopColor="oklch(0.3 0.1 275)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.corona} cx="0" cy="0" r="1" gradientTransform="translate(230 36) scale(24)" gradientUnits="userSpaceOnUse">
          <stop offset="0.55" stopColor="white" />
          <stop offset="0.7" stopColor="oklch(0.95 0.05 90)" stopOpacity="0.8" />
          <stop offset="1" stopColor="oklch(0.85 0.08 280)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.bead}>
          <stop stopColor="white" />
          <stop offset="0.3" stopColor="oklch(0.97 0.06 90)" stopOpacity="0.8" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <pattern id={ids.tile} width="420" height="96" patternUnits="userSpaceOnUse">
          <Dots dots={ECLIPSE_STARS} fill="oklch(0.95 0.02 270)" />
          <rect width="420" height="96" fill={`url(#${ids.halo})`} />
          <circle cx="230" cy="36" r="24" fill={`url(#${ids.corona})`} />
          <circle cx="230" cy="36" r="13" fill="oklch(0.09 0.02 270)" />
          <circle cx="220.5" cy="27" r="7" fill={`url(#${ids.bead})`} />
          <path d="M0 78C70 72 140 80 230 74S360 72 420 78V96H0Z" fill="oklch(0.12 0.03 270)" />
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

const ORBIT_STARS = scatter(223, 50, 460, 50);
const ORBIT_LIGHTS = scatter(227, 40, 160, 1);

function Orbit() {
  const ids = useIds("space", "planet", "rim", "sun", "soft", "tile");
  return (
    <Scene id="orbit">
      <defs>
        <linearGradient id={ids.space} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.1 0.02 260)" />
          <stop offset="1" stopColor="oklch(0.16 0.04 250)" />
        </linearGradient>
        <radialGradient id={ids.planet} cx="0" cy="0" r="1" gradientTransform="translate(300 40) scale(200 120)" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.42 0.1 230)" />
          <stop offset="0.5" stopColor="oklch(0.25 0.07 245)" />
          <stop offset="1" stopColor="oklch(0.12 0.03 260)" />
        </radialGradient>
        <radialGradient id={ids.sun}>
          <stop stopColor="white" />
          <stop offset="0.25" stopColor="oklch(0.95 0.08 90)" stopOpacity="0.7" />
          <stop offset="1" stopColor="oklch(0.85 0.1 220)" stopOpacity="0" />
        </radialGradient>
        <filter id={ids.soft} x="-40" y="-40" width="560" height="200" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
        <pattern id={ids.tile} width="460" height="96" patternUnits="userSpaceOnUse">
          <Dots dots={ORBIT_STARS} fill="oklch(0.95 0.02 250)" />
          <circle cx="290" cy="250" r="214" fill="none" stroke="oklch(0.78 0.14 220)" strokeOpacity="0.55" strokeWidth="5" filter={`url(#${ids.soft})`} />
          <circle cx="290" cy="250" r="212" fill={`url(#${ids.planet})`} />
          <circle cx="290" cy="250" r="212" fill="none" stroke="oklch(0.88 0.1 215)" strokeOpacity="0.8" strokeWidth="0.8" />
          <g fill="oklch(0.9 0.12 80)">
            {ORBIT_LIGHTS.map((light, index) => (
              <circle key={index} cx={230 + light.x * 0.9} cy={52 + light.t * 26} r={0.35 + light.r * 0.35} fillOpacity={0.5 + light.o * 0.4} />
            ))}
          </g>
          <ellipse cx="392" cy="44" rx="34" ry="9" fill={`url(#${ids.sun})`} />
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.space})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

const SKYLINE = [
  [0, 64, 22], [24, 60, 16], [42, 66, 20], [64, 58, 14], [80, 62, 18], [100, 48, 16], [118, 40, 12], [132, 52, 20],
  [154, 34, 14], [170, 44, 18], [190, 26, 12], [204, 38, 22], [228, 50, 16], [246, 30, 18], [266, 46, 14], [282, 36, 20],
  [304, 54, 16], [322, 42, 14], [338, 58, 22], [362, 50, 18], [382, 62, 18],
] as const;

function Skyline() {
  const ids = useIds("sky", "haze", "tile");
  return (
    <Scene id="skyline">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.16 0.05 285)" />
          <stop offset="0.65" stopColor="oklch(0.32 0.12 320)" />
          <stop offset="1" stopColor="oklch(0.55 0.18 350)" />
        </linearGradient>
        <linearGradient id={ids.haze} x1="0" y1="20" x2="0" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.7 0.2 350)" stopOpacity="0" />
          <stop offset="1" stopColor="oklch(0.7 0.2 350)" stopOpacity="0.35" />
        </linearGradient>
        <pattern id={ids.tile} width="400" height="96" patternUnits="userSpaceOnUse">
          <rect width="400" height="96" fill={`url(#${ids.haze})`} />
          <circle cx="300" cy="18" r="6" fill="oklch(0.95 0.03 90)" fillOpacity="0.9" />
          {SKYLINE.map(([x, top, w], index) => (
            <g key={index}>
              <rect x={x - 1} y={top} width={w + 3} height={96 - top} fill="oklch(0.12 0.03 290)" />
              {Array.from({ length: Math.floor((70 - top) / 5) }, (_, row) =>
                Array.from({ length: Math.floor(w / 5) }, (_, col) =>
                  (index * 7 + row * 3 + col * 5) % 4 === 0 ? (
                    <rect key={`${row}-${col}`} x={x + 2 + col * 5} y={top + 3 + row * 5} width="1.6" height="1.6"
                      fill={(index + col) % 3 === 0 ? "oklch(0.85 0.12 200)" : "oklch(0.88 0.13 80)"} fillOpacity="0.85" />
                  ) : null,
                ),
              )}
            </g>
          ))}
          <path d="M150 33V24M192 25V14" stroke="oklch(0.12 0.03 290)" strokeWidth="1.2" />
          <circle cx="192" cy="13.5" r="1.2" fill="oklch(0.7 0.25 25)" />
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

function CloudSea() {
  const ids = useIds("sky", "sun", "soft", "tile");
  const R = [16, 24, 13, 28, 19, 11, 22, 15, 26, 18];
  const layer = (y: number, color: string, opacity: number, shift: number) => {
    let d = `M-30 96V${y}`;
    let x = -30;
    let i = shift;
    while (x < 450) {
      const r = R[i % R.length];
      d += `a${r} ${(r * 0.62).toFixed(1)} 0 0 1 ${r * 2} 0`;
      x += r * 2;
      i += 3;
    }
    return <path d={`${d}V96Z`} fill={color} fillOpacity={opacity} />;
  };
  return (
    <Scene id="cloud-sea">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.25 0.07 275)" />
          <stop offset="0.6" stopColor="oklch(0.42 0.12 325)" />
          <stop offset="1" stopColor="oklch(0.78 0.12 55)" />
        </linearGradient>
        <radialGradient id={ids.sun} cx="0" cy="0" r="1" gradientTransform="translate(250 66) scale(90 30)" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.98 0.06 90)" />
          <stop offset="0.25" stopColor="oklch(0.92 0.1 70)" stopOpacity="0.7" />
          <stop offset="1" stopColor="oklch(0.85 0.12 50)" stopOpacity="0" />
        </radialGradient>
        <filter id={ids.soft} x="-40" y="0" width="520" height="140" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
        <pattern id={ids.tile} width="420" height="96" patternUnits="userSpaceOnUse">
          <rect width="420" height="96" fill={`url(#${ids.sun})`} />
          <g filter={`url(#${ids.soft})`}>
            {layer(68, "oklch(0.8 0.08 340)", 0.7, 0)}
            {layer(76, "oklch(0.66 0.1 315)", 0.85, 4)}
            {layer(84, "oklch(0.5 0.1 295)", 0.95, 7)}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.sky})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}

function InkMountains() {
  const ids = useIds("paper", "mist", "tile");
  const ridge = (base: number, amp: number, phase: number, color: string) => {
    let d = `M0 ${base}`;
    for (let x = 0; x <= 400; x += 25) {
      const y = base - amp * Math.abs(Math.sin((x + phase) / 37)) - (amp / 2) * Math.abs(Math.sin((x + phase) / 13));
      d += `L${x} ${y.toFixed(1)}`;
    }
    return <path d={`${d}L400 96L0 96Z`} fill={color} />;
  };
  return (
    <Scene id="ink">
      <defs>
        <linearGradient id={ids.paper} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.96 0.012 85)" />
          <stop offset="1" stopColor="oklch(0.9 0.015 85)" />
        </linearGradient>
        <linearGradient id={ids.mist} x1="0" y1="30" x2="0" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="oklch(0.96 0.012 85)" stopOpacity="0" />
          <stop offset="1" stopColor="oklch(0.96 0.012 85)" stopOpacity="0.9" />
        </linearGradient>
        <pattern id={ids.tile} width="400" height="96" patternUnits="userSpaceOnUse">
          <circle cx="262" cy="22" r="8" fill="oklch(0.6 0.19 30)" fillOpacity="0.85" />
          {ridge(46, 22, 10, "oklch(0.72 0.01 250)")}
          <rect width="400" height="96" fill={`url(#${ids.mist})`} />
          {ridge(60, 20, 90, "oklch(0.5 0.01 250)")}
          <rect y="40" width="400" height="56" fill={`url(#${ids.mist})`} />
          {ridge(76, 12, 170, "oklch(0.42 0.012 250)")}
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${ids.paper})`} />
      <rect width="100%" height="96" fill={`url(#${ids.tile})`} />
    </Scene>
  );
}
