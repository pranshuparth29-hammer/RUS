/**
 * Crisp inline SVG icons for vehicle tiers and UI affordances.
 */

export function getVehicleIcon(type, accent = '#111111') {
  switch (type) {
    case 'bike':
      return `
        <svg width="36" height="28" viewBox="0 0 48 34" fill="none" aria-hidden="true">
          <circle cx="11" cy="24" r="6" stroke="#111" stroke-width="2.6" fill="#fff"/>
          <circle cx="37" cy="24" r="6" stroke="#111" stroke-width="2.6" fill="#fff"/>
          <path d="M11 24L19 13H29L37 24" stroke="${accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M27 9H33L35 13" stroke="#111" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="11" cy="24" r="1.8" fill="#111"/>
          <circle cx="37" cy="24" r="1.8" fill="#111"/>
        </svg>`;

    case 'auto':
      return `
        <svg width="38" height="28" viewBox="0 0 48 34" fill="none" aria-hidden="true">
          <path d="M8 23V13C8 9.7 10.7 7 14 7H29C32.5 7 35.5 9.3 36.6 12.6L40 23H8Z" fill="${accent}" stroke="#111" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M12 11H24V17H12V11Z" fill="#fff" opacity="0.9"/>
          <path d="M27 11H32.5L34.5 17H27V11Z" fill="#d9f0ff"/>
          <circle cx="13" cy="25" r="4.2" fill="#111"/>
          <circle cx="34" cy="25" r="4.2" fill="#111"/>
          <circle cx="13" cy="25" r="1.5" fill="#fff"/>
          <circle cx="34" cy="25" r="1.5" fill="#fff"/>
        </svg>`;

    case 'hatchback':
      return `
        <svg width="42" height="28" viewBox="0 0 54 34" fill="none" aria-hidden="true">
          <path d="M7 22L11 13.5C12.3 10.8 15 9 18 9H31.5C34.5 9 37.3 10.6 38.9 13.2L43 16.5L47 18.5C48.2 19.1 49 20.3 49 21.7V23.5H5V22H7Z" fill="#fff" stroke="#111" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M14 15.5L16.2 11.8H26V15.5H14Z" fill="${accent}" opacity="0.22"/>
          <path d="M28.5 11.8H33.5C34.6 11.8 35.6 12.4 36.2 13.3L37.5 15.5H28.5V11.8Z" fill="${accent}" opacity="0.22"/>
          <circle cx="14.5" cy="24.5" r="4.5" fill="#111"/>
          <circle cx="39.5" cy="24.5" r="4.5" fill="#111"/>
          <circle cx="14.5" cy="24.5" r="1.6" fill="#fff"/>
          <circle cx="39.5" cy="24.5" r="1.6" fill="#fff"/>
        </svg>`;

    case 'sedan':
      return `
        <svg width="42" height="28" viewBox="0 0 56 34" fill="none" aria-hidden="true">
          <path d="M5 22.5L8.5 16L16 10H33L41 16L49.5 18C50.7 18.3 51.5 19.4 51.5 20.6V23.5H5V22.5Z" fill="#111" stroke="#111" stroke-width="2" stroke-linejoin="round"/>
          <path d="M12.5 15.8L17.2 11.8H26.5V15.8H12.5Z" fill="#dce3ea"/>
          <path d="M28.5 11.8H32.6L37.5 15.8H28.5V11.8Z" fill="#dce3ea"/>
          <rect x="44" y="18.2" width="4" height="2" rx="1" fill="${accent}"/>
          <circle cx="14.5" cy="24.5" r="4.5" fill="#111" stroke="#fff" stroke-width="1.5"/>
          <circle cx="41.5" cy="24.5" r="4.5" fill="#111" stroke="#fff" stroke-width="1.5"/>
          <circle cx="14.5" cy="24.5" r="1.5" fill="#fff"/>
          <circle cx="41.5" cy="24.5" r="1.5" fill="#fff"/>
        </svg>`;

    case 'ev':
      return `
        <svg width="44" height="28" viewBox="0 0 56 34" fill="none" aria-hidden="true">
          <path d="M5 22.5V15.5C5 12 7.8 9.2 11.3 9.2H34.5C37.5 9.2 40.3 10.6 42.1 13L46 16.5L50 18C51.2 18.5 52 19.6 52 20.9V23.5H5V22.5Z" fill="${accent}" stroke="#00695c" stroke-width="2" stroke-linejoin="round"/>
          <path d="M10.5 12.2H22V16.5H9.5V13.2C9.5 12.6 9.9 12.2 10.5 12.2Z" fill="#e6fbf7"/>
          <path d="M24.2 12.2H34.5C36 12.2 37.3 12.9 38.2 14L40.2 16.5H24.2V12.2Z" fill="#e6fbf7"/>
          <path d="M18.5 18L16 21H18.4L17 23.2" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="14" cy="24.5" r="4.5" fill="#111" stroke="#fff" stroke-width="1.4"/>
          <circle cx="42" cy="24.5" r="4.5" fill="#111" stroke="#fff" stroke-width="1.4"/>
          <circle cx="14" cy="24.5" r="1.5" fill="#fff"/>
          <circle cx="42" cy="24.5" r="1.5" fill="#fff"/>
        </svg>`;

    case 'suv':
    default:
      return `
        <svg width="44" height="28" viewBox="0 0 56 34" fill="none" aria-hidden="true">
          <path d="M5 22.5V12.5C5 10.3 6.8 8.5 9 8.5H34.5C37.2 8.5 39.7 9.8 41.2 12L44.5 16L49.5 17.6C50.7 18 51.5 19.1 51.5 20.4V23.5H5V22.5Z" fill="#1f2937" stroke="#111" stroke-width="2" stroke-linejoin="round"/>
          <path d="M9.5 11.8H20V16.2H9.5V11.8Z" fill="#e5e7eb"/>
          <path d="M22.2 11.8H33.5L36.8 16.2H22.2V11.8Z" fill="#e5e7eb"/>
          <circle cx="14" cy="24.5" r="4.6" fill="#111" stroke="#fff" stroke-width="1.4"/>
          <circle cx="42" cy="24.5" r="4.6" fill="#111" stroke="#fff" stroke-width="1.4"/>
          <circle cx="14" cy="24.5" r="1.6" fill="#fff"/>
          <circle cx="42" cy="24.5" r="1.6" fill="#fff"/>
        </svg>`;
  }
}

export const UI_ICONS = {
  pin: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  clock: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  user: `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>`,
  gps: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>`,
};
