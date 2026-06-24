// The fee and weight math, pulled out as plain functions so it can be used
// without a fees call when you already hold the rates. Fees.quote() is the
// convenient path; these are the parts it adds up.

export interface Dimensions {
  /** Width in centimetres. */
  w: number;
  /** Height in centimetres. */
  h: number;
  /** Length in centimetres. */
  l: number;
}

/** Volumetric weight in kilograms: width x height x length x 0.0002. */
export function volumetricWeight(d: Dimensions): number {
  return d.w * d.h * d.l * 0.0002;
}

/** The greater of the actual weight and the volumetric weight, in kilograms. */
export function billableWeight(actualKg: number, dimensions?: Dimensions): number {
  const volumetric = dimensions ? volumetricWeight(dimensions) : 0;
  return Math.max(volumetric, actualKg);
}

/** Overweight surcharge. The first 5 kg are free; the rest bill per kilogram. */
export function overweightFee(billableKg: number, oversizeFee: number): number {
  if (billableKg <= 5) return 0;
  return (billableKg - 5) * oversizeFee;
}

/** A percentage of a base amount, e.g. the COD or insurance cut. */
export function percentageFee(percentage: number, base: number): number {
  return (percentage / 100) * base;
}
