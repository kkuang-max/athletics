import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 20, stroke = "currentColor"): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke,
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
});
const icon = (paths: React.ReactNode) =>
  function Icon({ size, stroke, ...rest }: P) {
    return (
      <svg {...base(size, stroke as string)} {...rest}>
        {paths}
      </svg>
    );
  };

export const IconRecord = icon(
  <>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3" />
  </>,
);
export const IconBack = icon(<path d="M15 5l-7 7 7 7" />);
export const IconNext = icon(<path d="M9 5l7 7-7 7" />);
export const IconWarn = icon(
  <>
    <path d="M12 3l10 18H2z" />
    <path d="M12 10v5M12 18v.01" />
  </>,
);
export const IconRotate = icon(
  <>
    <path d="M20 12a8 8 0 1 1-2.3-5.6" />
    <path d="M20 4v5h-5" />
  </>,
);
export const IconPlus = icon(<path d="M12 5v14M5 12h14" />);
export const IconMinus = icon(<path d="M5 12h14" />);
export const IconLayers = icon(
  <>
    <path d="M12 3l9 5-9 5-9-5z" />
    <path d="M3 13l9 5 9-5" />
  </>,
);
export const IconCompare = icon(
  <>
    <circle cx="9" cy="12" r="6" />
    <circle cx="15" cy="12" r="6" />
  </>,
);
export const IconCheck = icon(<path d="M5 12l5 5 9-10" />);
export const IconPlay = icon(<path d="M7 5l12 7-12 7z" />);
export const IconPause = icon(<path d="M8 5v14M16 5v14" />);
export const IconStepBack = icon(<path d="M17 6l-8 6 8 6M7 6v12" />);
export const IconStepFwd = icon(<path d="M7 6l8 6-8 6M17 6v12" />);
export const IconRestart = icon(
  <>
    <path d="M4 12a8 8 0 1 0 2.3-5.6" />
    <path d="M4 4v5h5" />
  </>,
);
export const IconUpload = icon(
  <>
    <path d="M12 16V4M6 10l6-6 6 6" />
    <path d="M4 20h16" />
  </>,
);
export const IconBookmark = icon(<path d="M6 4h12v17l-6-4-6 4z" />);
export const IconSearch = icon(
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </>,
);
export const IconTrash = icon(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />);
export const IconLoop = icon(
  <>
    <path d="M4 12a6 6 0 0 1 6-6h8M15 3l3 3-3 3" />
    <path d="M20 12a6 6 0 0 1-6 6H6M9 21l-3-3 3-3" />
  </>,
);
export const IconLock = icon(
  <>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </>,
);
export const IconDownload = icon(
  <>
    <path d="M12 4v12M6 10l6 6 6-6" />
    <path d="M4 20h16" />
  </>,
);
export const IconReset = icon(
  <>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4l3 2" />
  </>,
);
