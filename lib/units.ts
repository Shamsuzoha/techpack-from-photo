// Lengths are stored in centimetres and shown in the unit the person picked.
import type { Unit } from './types';

export const CM_PER_INCH = 2.54;
export const OZ_PER_GSM = 1 / 33.9057; // 1 oz per square yard is 33.9057 g per square metre

/** A stored length as the number to show. Inches are rounded to the nearest eighth, as tape measures read. */
export function show(cm: number | null, unit: Unit): number | null {
  if (cm === null || !Number.isFinite(cm)) return null;
  if (unit === 'cm') return Math.round(cm * 100) / 100;
  return Math.round((cm / CM_PER_INCH) * 8) / 8;
}

/** A typed number in the person's unit, as centimetres. */
export function store(value: number | null, unit: Unit): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  return unit === 'cm' ? value : Math.round(value * CM_PER_INCH * 1000) / 1000;
}

/** A length as text: "53", "21.5", "20 7/8". */
export function format(cm: number | null, unit: Unit): string {
  const n = show(cm, unit);
  if (n === null) return '';
  if (unit === 'cm') return String(Math.round(n * 10) / 10);
  const sign = n < 0 ? '-' : '';
  const whole = Math.floor(Math.abs(n));
  const eighths = Math.round((Math.abs(n) - whole) * 8);
  if (!eighths) return `${sign}${whole}`;
  const divisor = eighths % 4 === 0 ? 4 : eighths % 2 === 0 ? 2 : 1;
  const fraction = `${eighths / divisor}/${8 / divisor}`;
  return whole ? `${sign}${whole} ${fraction}` : `${sign}${fraction}`;
}

/** Reads what a person typed: "53", "21,5", "20 7/8", "7/8". Returns null for anything else. */
export function parse(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  const mixed = /^(-?\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+))?$/.exec(t);
  if (mixed) {
    const whole = Number(mixed[1]);
    const part = mixed[2] && Number(mixed[3]) ? Number(mixed[2]) / Number(mixed[3]) : 0;
    return whole < 0 ? whole - part : whole + part;
  }
  const fraction = /^(\d+)\/(\d+)$/.exec(t);
  if (fraction && Number(fraction[2])) return Number(fraction[1]) / Number(fraction[2]);
  return null;
}

export const gsmToOz = (gsm: number) => Math.round(gsm * OZ_PER_GSM * 10) / 10;
