import { env } from './env';

// Domain constants. Environment-specific values live in config/env.js.

export const COLLECTIONS = Object.freeze({
  // This app's user collection (name comes from .env)
  users: env.collections.users,
  maps: 'maps',
  gallery: 'gallery', // maps/{mapId}/gallery
});

export const ROLES = Object.freeze({ admin: 'admin', employee: 'employee', guest: 'guest' });

export const SESSION_KEY = 'maatoshree_admin_session_uid';

// ── Plots ────────────────────────────────────────────────────────────────────
/** Brand navy, used for "All" / "Total" filters and counts. */
export const BRAND_NAVY = '#07203E';

export const SQM_TO_SQFT = 10.7639;

export const PLOT_CATEGORIES = ['Residential', 'Commercial', 'Semi-Commercial', 'Corner'];

/** Sales-pipeline order. */
export const PLOT_STATUSES = ['Available', 'Booked', 'Token', 'Part Payment', 'Agreement', 'Sold'];

/** Price is already agreed with a buyer - bulk rate updates must not touch it. */
export const PRICE_LOCKED_STATUSES = new Set(['Token', 'Part Payment', 'Agreement', 'Sold']);

export const FACINGS = [
  'North', 'South', 'East', 'West',
  'North-East', 'North-West', 'South-East', 'South-West',
];

export const STATUS_COLORS = {
  Available: '#1F66C1',
  Booked: '#F59E0B',
  Token: '#111827',
  'Part Payment': '#10B981',
  Agreement: '#EF4444',
  Sold: '#64748B',
};

export const CATEGORY_COLORS = {
  Residential: '#07203E',
  Commercial: '#8B5CF6',
  'Semi-Commercial': '#06B6D4',
  Corner: '#EC4899',
};

export const CATEGORY_SHORT = {
  Residential: 'R',
  Commercial: 'C',
  'Semi-Commercial': 'SC',
  Corner: 'CR',
};

export const PLOT_SORTS = [
  { value: 'plotNo', label: 'Plot No (1, 2, 3…)' },
  { value: 'area', label: 'Area' },
  { value: 'price', label: 'Price (high → low)' },
  { value: 'status', label: 'Status' },
];
