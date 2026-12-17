import React from "react";

interface AuthorityIconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * RTA Dubai official-inspired red swept banner emblem
 */
export function RtaLogoIcon({ size = 24, className = "" }: AuthorityIconProps) {
  const w = Math.round(size * 1.65);
  const h = Math.round(size * 1.15);
  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 48 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="RTA"
    >
      <path
        d="M3 24.5L39 6.5C41.2 5.4 43.8 7 43.5 9.5L42.3 18.8C42.1 20.1 41.2 21.1 39.9 21.4L4.6 26.8C2.6 27.1 1.3 25.3 3 24.5Z"
        fill="#E52329"
      />
      <text
        x="26.5"
        y="19.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="9.5"
        fontWeight="900"
        fontFamily="Inter, Arial, sans-serif"
        letterSpacing="0.5"
      >
        RTA
      </text>
    </svg>
  );
}

/**
 * Salik Dubai official-inspired toll gate parallelogram emblem
 */
export function SalikLogoIcon({ size = 24, className = "" }: AuthorityIconProps) {
  const w = Math.round(size * 1.45);
  const h = Math.round(size * 1.15);
  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 42 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Salik"
    >
      {/* Left angled toll bar */}
      <polygon points="4,12 24,6 24,14 4,20" fill="#94A3B8" />
      {/* Right bold blue-slate base bar */}
      <polygon points="18,18 38,12 38,20 18,26" fill="#2563EB" />
      {/* Top highlight corner */}
      <polygon points="24,6 32,9 24,14" fill="#1E40AF" />
    </svg>
  );
}

/**
 * Darb Abu Dhabi official-inspired stylized "D" highway emblem
 */
export function DarbLogoIcon({ size = 24, className = "" }: AuthorityIconProps) {
  const s = Math.round(size * 1.35);
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Darb"
    >
      {/* Blue outer D frame */}
      <path
        d="M8 6H18.5C25.4 6 30 10.7 30 18C30 25.3 25.4 30 18.5 30H8V6Z"
        stroke="#0EA5E9"
        strokeWidth="3.8"
        strokeLinejoin="round"
        fill="none"
      />
      {/* Ascending green highway slash inside the D */}
      <path
        d="M9.5 27.5L23.5 13.5L21 21.5L13 28.5"
        fill="#22C55E"
      />
      <path
        d="M11 26L23.5 13.5"
        stroke="#16A34A"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Dubai Police official-inspired green crest shield emblem
 */
export function DubaiPoliceLogoIcon({ size = 24, className = "" }: AuthorityIconProps) {
  const s = Math.round(size * 1.35);
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Dubai Police"
    >
      {/* Green Shield */}
      <path
        d="M18 3L30 7.8V16.8C30 24.4 24.8 30.2 18 33C11.2 30.2 6 24.4 6 16.8V7.8L18 3Z"
        fill="#15803D"
      />
      <path
        d="M18 5.6L27.5 9.4V16.6C27.5 22.8 23.3 27.7 18 30.2C12.7 27.7 8.5 22.8 8.5 16.6V9.4L18 5.6Z"
        fill="#22C55E"
        fillOpacity="0.22"
        stroke="#BBF7D0"
        strokeWidth="1.2"
      />
      {/* Stylized star & dhow waves */}
      <path
        d="M18 10.5L19.4 14.3L23.4 14.5L20.3 17L21.3 20.9L18 18.7L14.7 20.9L15.7 17L12.6 14.5L16.6 14.3L18 10.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M12.5 23.2C14.2 24.4 16 24.9 18 24.9C20 24.9 21.8 24.4 23.5 23.2"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
