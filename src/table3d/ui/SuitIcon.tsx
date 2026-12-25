import type { Suit } from '../contract';

/** The four Italian suits as small line drawings, in the colour of the text around them. */
export function SuitIcon({ suit, className }: { suit: Suit; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {suit === 'coins' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5.6" />
          <path d="M12 6.4v11.2M6.4 12h11.2M8.05 8.05l7.9 7.9M15.95 8.05l-7.9 7.9" strokeWidth="1.1" />
        </>
      )}
      {suit === 'cups' && (
        <>
          <path d="M6 3.5h12c.3 5.6-1.8 9-6 9s-6.3-3.4-6-9z" />
          <path d="M12 12.5v5M8 20.5c.4-2 2-3 4-3s3.6 1 4 3z" />
          <path d="M6.2 6.8h11.6" strokeWidth="1.1" />
        </>
      )}
      {suit === 'swords' && (
        <>
          <path d="M20.5 3.5 9.3 14.7M20.5 3.5l-4.2.7L7.4 13.1l3.5 3.5 8.9-8.9z" />
          <path d="M5.4 12.2l6.4 6.4M8.1 15.9l-4 4" />
          <circle cx="3.7" cy="20.3" r="1.1" />
        </>
      )}
      {suit === 'clubs' && (
        <>
          <path d="M5 20.8c-1-.7-1.5-1.8-.8-3L13 5.2C14.6 2.9 18 2.2 19.9 4c1.9 1.9 1.3 5.3-1 6.9L6.9 20.2c-.7.6-1.4.9-1.9.6z" />
          <path d="M13.2 8.6c.9 0 1.7-.5 2-1.3M10.2 14.9c-.2-.9-.9-1.5-1.7-1.6M16.8 10.2c-.1-.7-.5-1.1-1.1-1.3" strokeWidth="1.2" />
        </>
      )}
    </svg>
  );
}
