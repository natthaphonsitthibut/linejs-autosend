import { z } from 'zod';

export const badNameCharacter = 'ชื่อมีอักขระที่ใช้ไม่ได้ (อักขระควบคุม อักขระที่มองไม่เห็น หรือวรรณยุกต์ซ้อนเกิน 3 ตัว)';
/** Control, format (zero-width, direction marks, BOM), private-use and lone surrogate characters. */
const hidden = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/u;
/** More than three marks on one letter stack up out of the line (Thai needs at most three). */
const stacked = /\p{M}{4,}/u;

/** Characters as PostgreSQL's length() counts them: a surrogate pair (most emoji) is one. */
const codePoints = (s: string) => s.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '_').length;

/**
 * A name people see in the console (team, LINE account, OA, round): NFC, every run of white space one space,
 * trimmed; then 1–`max` code points (what PostgreSQL's length() counts) with no hidden characters.
 */
export const displayName = (max: number, reason: string) =>
  z
    .string({ error: reason })
    .transform((s) =>
      s
        .normalize('NFC')
        .replace(/\p{White_Space}+/gu, ' ')
        .trim(),
    )
    .pipe(
      z
        .string()
        .refine((s) => !hidden.test(s) && !stacked.test(s), badNameCharacter)
        .refine((s) => codePoints(s) >= 1 && codePoints(s) <= max, reason),
    );
