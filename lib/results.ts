// Every claim filed with an agency. Update as claims are filed and checks arrive.
export type FiledClaim = { amount: number; filed: string; paid?: string; days?: number };

export const CLAIMS: FiledClaim[] = [
  { amount: 3125.0, filed: 'November 24, 2026', paid: 'December 2, 2026', days: 8 },
  { amount: 3609.76, filed: 'November 28, 2026', paid: 'December 14, 2026', days: 16 },
  { amount: 1209.76, filed: 'November 28, 2026', paid: 'December 14, 2026', days: 16 },
  { amount: 3125.0, filed: 'November 30, 2026', paid: 'December 8, 2026', days: 8 },
  { amount: 3125.0, filed: 'November 30, 2026', paid: 'December 8, 2026', days: 8 },
  { amount: 10856.8, filed: 'November 28, 2026' },
  { amount: 17019.97, filed: 'November 28, 2026' },
  { amount: 752.03, filed: 'November 28, 2026' },
];

export const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
