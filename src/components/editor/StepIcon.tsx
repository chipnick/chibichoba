/** Line icons for the step rail (24 px grid, 1.6 px stroke, currentColor). */
const paths: Record<string, React.ReactNode> = {
  face: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="9" cy="11" r="0.9" fill="currentColor" />
      <circle cx="15" cy="11" r="0.9" fill="currentColor" />
      <path d="M9.2 14.8c1.6 1.4 4 1.4 5.6 0" />
    </>
  ),
  hair: (
    <>
      <path d="M5 14c0-5 3-9 7-9s7 4 7 9" />
      <path d="M5 14c0 3 1 5 2 6M19 14c0 3-1 5-2 6" />
      <path d="M7.5 10.5c2.5.8 5.8-.4 7.5-3 .6 1.6 1.6 2.6 3 3" />
    </>
  ),
  top: (
    <path d="M9 4.5 4.5 7 3 12l3 1 1-2.5V20h10v-9.5l1 2.5 3-1-1.5-5L15 4.5c-.6 1.4-1.7 2.1-3 2.1S9.6 5.9 9 4.5Z" />
  ),
  bottoms: (
    <>
      <path d="M7 3.5h10l1.5 17h-4.5L12 10l-2 10.5H5.5L7 3.5Z" />
      <path d="M7 6.5h10" />
    </>
  ),
  accessories: (
    <>
      <circle cx="7" cy="14" r="3.2" />
      <circle cx="17" cy="14" r="3.2" />
      <path d="M10.2 13.6c1.1-.8 2.5-.8 3.6 0M3.8 13 2.5 9.5M20.2 13l1.3-3.5" />
    </>
  ),
  prints: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="m12 8 1.2 2.5 2.8.4-2 2 .5 2.7L12 14.200l-2.500 1.400.5-2.700-2-2 2.800-.400Z" />
    </>
  ),
  gear: (
    <>
      <path d="M14.5 4.5 19.5 9.5l-2 2-5-5ZM12.5 6.5 4 15l-.5 4.5L8 19l8.5-8.5" />
      <path d="M6.5 16.5l1 1" />
    </>
  ),
  companion: (
    <>
      <path d="M6.5 20.5c-1.5-2-1.5-5 .5-7 1.2-1.2 3-1.7 5-1.7s3.8.5 5 1.7c2 2 2 5 .5 7H6.5Z" />
      <path d="M8 12.5 6.5 6l3.5 3M16 12.5 17.5 6 14 9" />
      <circle cx="10" cy="15" r="0.8" fill="currentColor" />
      <circle cx="14" cy="15" r="0.8" fill="currentColor" />
    </>
  ),
  base: (
    <>
      <ellipse cx="12" cy="9.5" rx="8.5" ry="3" />
      <path d="M3.5 9.5v4.5c0 1.7 3.8 3 8.5 3s8.5-1.3 8.5-3V9.5" />
    </>
  ),
  keychain: (
    <>
      <circle cx="12" cy="6.5" r="3.5" />
      <path d="M12 10v2.5" />
      <rect x="8.5" y="12.5" width="7" height="8.5" rx="3.2" />
    </>
  ),
  box: (
    <>
      <rect x="4" y="8.5" width="16" height="12" rx="1.5" />
      <path d="M3 8.5h18M12 8.5v12M12 8.5C10 4.5 6.5 4.5 7 7c.3 1.3 3 1.5 5 1.5ZM12 8.5c2-4 5.5-4 5-1.5-.3 1.3-3 1.5-5 1.5Z" />
    </>
  ),
};
export function StepIcon({ id }: { id: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[id]}
    </svg>
  );
}
