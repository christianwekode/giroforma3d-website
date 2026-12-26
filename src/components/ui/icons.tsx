import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function icon(size: number, strokeWidth: number, children: ReactNode) {
  return function Icon(props: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...props}
      >
        {children}
      </svg>
    );
  };
}

export const UploadIcon = icon(
  24,
  1.5,
  <path d="M12 3v12M17 8l-5-5-5 5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />,
);
export const FileIcon = icon(
  24,
  1.5,
  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6ZM14 2v6h6" />,
);
export const RotateIcon = icon(24, 1.5, <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8M21 3v5h-5" />);
export const PlusIcon = icon(24, 1.5, <path d="M5 12h14M12 5v14" />);
export const MinusIcon = icon(24, 1.5, <path d="M5 12h14" />);
export const FitIcon = icon(
  24,
  1.5,
  <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />,
);
export const LockIcon = icon(
  24,
  1.5,
  <path d="M6 11h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2ZM8 11V7a4 4 0 0 1 8 0v4" />,
);
export const CloseIcon = icon(24, 1.5, <path d="m6 6 12 12M18 6 6 18" />);
export const CheckIcon = icon(24, 1.5, <path d="M20 6 9 17l-5-5" />);
export const AlertIcon = icon(24, 1.5, <path d="M12 7v6M12 16.5v.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />);

export const SpeedIcon = icon(
  54,
  2.025,
  <path d="M22.5 4.5h9M27 31.5l6.75-6.75M45 31.5a18 18 0 1 1-36 0 18 18 0 0 1 36 0Z" />,
);
export const LayersIcon = icon(
  54,
  2.025,
  <path d="M27 4.5l22.5 11.25L27 27 4.5 15.75 27 4.5ZM4.5 27 27 38.25 49.5 27M4.5 38.25 27 49.5l22.5-11.25" />,
);
export const PriceIcon = icon(
  54,
  2.025,
  <>
    <path d="M28.33 5.83a4.5 4.5 0 0 0-3.2-1.33H9A4.5 4.5 0 0 0 4.5 9v16.13c0 1.2.48 2.35 1.33 3.2L25.4 47.9a5.47 5.47 0 0 0 7.7 0l14.8-14.8a5.47 5.47 0 0 0 0-7.7L28.33 5.83Z" />
    <circle cx="16.875" cy="16.875" r="2.25" />
  </>,
);

export function ArrowIcon(props: IconProps) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.44" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M.75 9.3h12.9M7.6 3.2l6.05 6.1-6.05 6.1" />
    </svg>
  );
}

export function MailIcon(props: IconProps) {
  return (
    <svg width="30" height="25" viewBox="0 0 30 25" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="1.62" y="2.46" width="26.76" height="20.59" rx="2.06" />
      <path d="M2.34 3.98 15 12.75l12.66-8.77" />
    </svg>
  );
}

export function PhoneIcon(props: IconProps) {
  return (
    <svg width="30" height="35" viewBox="0 0 30 35" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" {...props}>
      <rect x="1.13" y="2.29" width="21.36" height="30.84" rx="5" />
      <path d="M8.89 27.64h5.84" />
    </svg>
  );
}

export function InstagramIcon(props: IconProps) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path
        fillRule="evenodd"
        d="M4 8.667A4.667 4.667 0 0 1 8.667 4h6.666A4.667 4.667 0 0 1 20 8.667v6.666A4.667 4.667 0 0 1 15.333 20H8.667A4.667 4.667 0 0 1 4 15.333V8.667Zm11.333-1.334a1.333 1.333 0 1 0 2.666 0 1.333 1.333 0 0 0-2.666 0ZM8.667 12a3.333 3.333 0 1 0 6.666 0 3.333 3.333 0 0 0-6.666 0Z"
      />
    </svg>
  );
}
