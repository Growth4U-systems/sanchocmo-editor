import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base = {
  width: 16,
  height: 16,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function IconBack(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M10 3L5 8l5 5" />
    </svg>
  );
}

export function IconSave(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 14H4a1 1 0 01-1-1V3a1 1 0 011-1h7l2 2v9a1 1 0 01-1 1z" />
      <path d="M10 14v-4H6v4M6 2v3h4" />
    </svg>
  );
}

export function IconExport(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8 2v8M5 7l3 3 3-3" />
      <path d="M3 14h10" />
    </svg>
  );
}

export function IconKeyboard(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="2" y="4" width="12" height="8" rx="1.5" />
      <path d="M5 7h1M7.5 7h1M10 7h1M5 9.5h6" />
    </svg>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="8" cy="8" r="2" />
      <path d="M8 1.5v1.2M8 13.3v1.2M1.5 8h1.2M13.3 8h1.2M3.4 3.4l.85.85M11.75 11.75l.85.85M3.4 12.6l.85-.85M11.75 4.25l.85-.85" />
    </svg>
  );
}

export function IconMore(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="4" cy="8" r="1" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="8" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconAdd(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function IconSubtitles(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="2" y="4" width="12" height="8" rx="1.5" />
      <path d="M4.5 9h3M8.5 9h3M4.5 11h7" />
    </svg>
  );
}

export function IconVolume(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 6.5v3h2.5L8.5 12V4L5.5 6.5H3z" />
      <path d="M10.5 5.5a3.5 3.5 0 010 5" />
      <path d="M12 3.5a6 6 0 010 9" />
    </svg>
  );
}

export function IconMedia(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M2.5 4.5h11v9h-11z" />
      <path d="M6.5 9l2 1.5 2-1.5 2.5 2v-5H4v5l2.5-2z" />
    </svg>
  );
}

export function IconProject(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 4.5h10v8H3z" />
      <path d="M5.5 4.5V3.5h5v1M6.5 8h3M6.5 10h2" />
    </svg>
  );
}

export function IconSpark(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8 2l1 4 4 1-4 1-1 4-1-4-4-1 4-1 1-4z" />
    </svg>
  );
}
