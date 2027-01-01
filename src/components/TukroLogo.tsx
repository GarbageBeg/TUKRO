import React from 'react';

interface TukroLogoProps {
  size?: number;
  className?: string;
  accentColor?: string;
  primaryColor?: string;
  showFrame?: boolean;
  frameColor?: string;
}

/**
 * Shared minimal geometric TUKRO monogram mark used in opening animations,
 * headers, and loading states so it renders razor-sharp at any scale.
 */
export const TukroLogo: React.FC<TukroLogoProps> = ({
  size = 64,
  className = '',
  accentColor = 'var(--nx-accent, #7aa2f7)',
  primaryColor = 'var(--nx-text, #eceae4)',
  showFrame = false,
  frameColor = 'var(--nx-surface, #1c1e23)',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 128 128"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {showFrame && <rect width="128" height="128" rx="30" fill={frameColor} />}
    <g transform="translate(64 64)">
      {/* Outer architectural T arch */}
      <path
        d="M-36 -5 V-21 C-36 -31 -29 -38 -19 -38 C-10 -38 -4 -33 0 -28 C4 -33 10 -38 19 -38 C29 -38 36 -31 36 -21 V-5 H26 V-20 C26 -25 23 -28 18 -28 C12 -28 8.5 -23 8.5 -17 V30 C8.5 35 4.5 39 0 39 C-4.5 39 -8.5 35 -8.5 30 V-17 C-8.5 -23 -12 -28 -18 -28 C-23 -28 -26 -25 -26 -20 V-5 Z"
        fill={primaryColor}
      />
      {/* Left inner pillar */}
      <path
        d="M-21 30 V-9 C-21 -15 -17.5 -19 -13 -19 V-10 C-13 -8 -12.5 -5.5 -12.5 -4 V30 Z"
        fill={primaryColor}
      />
      {/* Right inner pillar */}
      <rect x="12.5" y="-3.5" width="8.5" height="33.5" rx="1.5" fill={primaryColor} />
      {/* Accent geometric notch */}
      <path
        d="M12.5 -18.5 H17.5 C22.5 -18.5 25.5 -15.5 25.5 -11 V-7.5 C21.5 -9.5 16.5 -11.5 12.5 -11.5 Z"
        fill={accentColor}
      />
      {/* Base bar */}
      <rect x="-16" y="31" width="32" height="9" rx="4.5" fill={primaryColor} />
    </g>
  </svg>
);
