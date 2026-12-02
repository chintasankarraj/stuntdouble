export function BrandMark({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sd-brand-grad" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill="#0B111E"
        stroke="url(#sd-brand-grad)"
        strokeOpacity="0.45"
        strokeWidth="2"
      />
      <path
        d="M32 12L49 19V31.5C49 42.2 41.7 50.6 32 53C22.3 50.6 15 42.2 15 31.5V19L32 12Z"
        fill="#10B981"
        fillOpacity="0.14"
        stroke="url(#sd-brand-grad)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M25 27L20 32L25 37"
        stroke="#34D399"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M39 27L44 32L39 37"
        stroke="#22D3EE"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="34.5"
        y1="24"
        x2="29.5"
        y2="40"
        stroke="#F8FAFC"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
