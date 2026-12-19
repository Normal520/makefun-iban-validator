// Fastest Bulk IBAN Checksum Validator (make.fun program/v1).
//
// One candidate IBAN per input line; one verdict per output line:
// '<CC> VALID', '<CC> INVALID', or 'XX INVALID' when the first two
// characters (after stripping spaces and uppercasing) are not both
// ASCII letters. A candidate is valid iff its stripped length is
// 15..34, it matches /^[A-Z]{2}\d{2}[A-Z0-9]+$/, and the ISO 13616
// mod-97 check (first four characters moved to the end, letters worth
// 10..35) leaves remainder 1.
//
// The whole file is scanned once as raw bytes. Spaces are skipped and
// lowercase is folded with a single AND (b & 223 lands in 65..90 iff b
// is an ASCII letter, either case), so no string is ever built for a
// line and non-ASCII bytes simply fail every range check. The mod-97
// remainder accumulates over the body as it streams past; the rotated
// four-character head is folded in when the line ends. A line whose
// verdict is already decided -- non-letter country code, bad
// check-digit position, illegal character, or a 35th stripped
// character -- is skipped straight to its newline. Verdict lines come
// from a precomputed table of all 676 country codes.
//
// Only the space character (0x20) is stripped, per the brief; a single
// trailing '\r' before the newline is also dropped so CRLF files
// validate the same as LF files.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

// grade-local hands over the directories through the environment; the
// grader mounts them at /input and /output.
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const name = readdirSync(inDir).find((f) => f.endsWith('.in'));
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

const VALID = [];
const INVALID = [];
for (let a = 0; a < 26; a++) {
  for (let b = 0; b < 26; b++) {
    const cc = String.fromCharCode(65 + a, 65 + b);
    VALID.push(cc + ' VALID\n');
    INVALID.push(cc + ' INVALID\n');
  }
}
const XX_INVALID = 'XX INVALID\n';

const out = [];
let i = 0;
while (i < n) {
  // One line. The outer condition guarantees at least one byte remains,
  // and that byte either is the newline of an empty line or starts a
  // line that ends at a newline or EOF, so each pass emits one verdict
  // and a trailing newline adds no phantom line.
  let pos = 0; // stripped length so far
  let idx = 0; // country-code index into VALID / INVALID
  let c0 = 0;
  let c1 = 0;
  let d2 = 0;
  let d3 = 0;
  let rem = 0;
  let verdict = null;
  while (i < n) {
    const b = buf[i++];
    if (b === 10) break;
    if (b === 32) continue;
    if (b === 13 && (i >= n || buf[i] === 10)) continue;
    if (pos >= 4) {
      if (pos < 34) {
        if (b >= 48 && b <= 57) rem = (rem * 10 + b - 48) % 97;
        else {
          const u = b & 223;
          if (u >= 65 && u <= 90) rem = (rem * 100 + u - 55) % 97;
          else verdict = INVALID[idx];
        }
      } else {
        verdict = INVALID[idx]; // 35th stripped character: too long
      }
    } else if (pos === 0) {
      c0 = b & 223;
      if (c0 < 65 || c0 > 90) verdict = XX_INVALID;
    } else if (pos === 1) {
      c1 = b & 223;
      if (c1 < 65 || c1 > 90) verdict = XX_INVALID;
      else idx = (c0 - 65) * 26 + c1 - 65;
    } else if (pos === 2) {
      d2 = b;
      if (b < 48 || b > 57) verdict = INVALID[idx];
    } else {
      d3 = b;
      if (b < 48 || b > 57) verdict = INVALID[idx];
    }
    pos++;
    if (verdict !== null) {
      while (i < n && buf[i] !== 10) i++;
      if (i < n) i++;
      break;
    }
  }
  if (verdict === null) {
    if (pos < 2) verdict = XX_INVALID;
    else if (pos < 15) verdict = INVALID[idx];
    else {
      // Fold in the rotated head: two letters (two digits each), then
      // the two check digits.
      rem = (rem * 100 + c0 - 55) % 97;
      rem = (rem * 100 + c1 - 55) % 97;
      rem = (rem * 10 + d2 - 48) % 97;
      rem = (rem * 10 + d3 - 48) % 97;
      verdict = rem === 1 ? VALID[idx] : INVALID[idx];
    }
  }
  out.push(verdict);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out.join(''));
