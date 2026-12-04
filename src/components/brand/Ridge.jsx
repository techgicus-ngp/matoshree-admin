/** The peaks and roofline from the logo, redrawn as a skyline for navy panels. */
export function Ridge({ className }) {
  return (
    <svg className={className} viewBox="0 0 600 300" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path d="M0 262 L150 92 L196 140 L174 163 L150 138 L40 262 Z" fill="#808285" />
      <path d="M600 262 L450 92 L404 140 L426 163 L450 138 L560 262 Z" fill="#808285" />
      <path d="M170 142 L300 12 L430 142 L398 174 L300 76 L202 174 Z" fill="#f97c05" />
      <path d="M190 262 V190 L300 96 V262 Z" fill="#a9abae" />
      <path d="M300 96 L410 190 V262 H300 Z" fill="#1d4776" />
      <path d="M232 262 V208 L300 150 L368 208 V262" fill="none" stroke="#fff" strokeWidth="6" />
      <path d="M278 204 h19 v17 h-19 z M303 204 h19 v17 h-19 z M278 227 h19 v17 h-19 z M303 227 h19 v17 h-19 z" fill="#fff" />
      <path d="M0 294 Q300 230 600 294 Q300 250 0 294 Z" fill="#fff" />
    </svg>
  );
}
