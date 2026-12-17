// Fastest bulk IBAN checksum validator: one pass over the input bytes.
// Head (CC + check digits) is folded in at the end: the rearranged number is
// bodyDigits followed by the 6 head digits, and 10^6 mod 97 = 27, so the
// checksum is (body mod 97) * 27 + head === 1 (mod 97). The body remainder is
// accumulated lazily (reduced only past 9e11, always exact in a double):
// four digits at a time via a SWAR digit check/value extraction, two letters
// at a time, and lines already known invalid are skipped with native indexOf.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const b = readFileSync(inDir + '/' + name);
const n = b.length;
let out = Buffer.allocUnsafe((n >> 1) + 64);
let o = 0;
let i = 0;
const TH = 900000000000;

while (i < n) {
  if (o + 11 > out.length) {
    const nb = Buffer.allocUnsafe(out.length * 2);
    out.copy(nb);
    out = nb;
  }
  let c = b[i];
  while (c === 32) c = b[++i];
  if (c >= 97 && c <= 122) c -= 32;
  if (c < 65 || c > 90) {
    out[o++] = 88; out[o++] = 88; out[o++] = 32;
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
    if (c === 10) { i++; continue; }
    const j = b.indexOf(10, i);
    i = j < 0 ? n : j + 1;
    continue;
  }
  const c1 = c;
  const v1 = c - 55;
  c = b[++i];
  while (c === 32) c = b[++i];
  if (c >= 97 && c <= 122) c -= 32;
  if (c < 65 || c > 90) {
    out[o++] = 88; out[o++] = 88; out[o++] = 32;
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
    if (c === 10) { i++; continue; }
    const j = b.indexOf(10, i);
    i = j < 0 ? n : j + 1;
    continue;
  }
  const c2 = c;
  const v2 = c - 55;
  c = b[++i];
  while (c === 32) c = b[++i];
  if (c < 48 || c > 57) {
    out[o++] = c1; out[o++] = c2; out[o++] = 32;
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
    if (c === 10) { i++; continue; }
    const j = b.indexOf(10, i);
    i = j < 0 ? n : j + 1;
    continue;
  }
  const d3 = c - 48;
  c = b[++i];
  while (c === 32) c = b[++i];
  if (c < 48 || c > 57) {
    out[o++] = c1; out[o++] = c2; out[o++] = 32;
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
    if (c === 10) { i++; continue; }
    const j = b.indexOf(10, i);
    i = j < 0 ? n : j + 1;
    continue;
  }
  const head = (v1 * 100 + v2) * 100 + d3 * 10 + (c - 48);
  i++;

  let len = 4;
  let rem = 0;
  let bad = 0;
  for (;;) {
    c = b[i];
    if (c >= 48 && c <= 57) {
      if (i + 4 <= n) {
        const w = (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
        if (((w & 0xf0f0f0f0) >>> 0) === 0x30303030 &&
            (((w + 0x06060606) & 0xf0f0f0f0) >>> 0) === 0x30303030) {
          const x = w - 0x30303030;
          const p = ((x & 0x00ff00ff) * 10) + ((x >>> 8) & 0x00ff00ff);
          rem = rem * 10000 + (p & 0xffff) * 100 + (p >>> 16);
          if (rem > TH) rem %= 97;
          i += 4;
          len += 4;
          if (len > 34) {
            bad = 1;
            const j = b.indexOf(10, i);
            i = j < 0 ? n : j + 1;
            break;
          }
          if (b[i] === 32) i++;
          continue;
        }
      }
      rem = rem * 10 + (c - 48);
      if (rem > TH) rem %= 97;
      i++;
      if (++len > 34) {
        bad = 1;
        const j = b.indexOf(10, i);
        i = j < 0 ? n : j + 1;
        break;
      }
    } else if ((c | 32) >= 97 && (c | 32) <= 122) {
      const cB = b[i + 1];
      if ((cB | 32) >= 97 && (cB | 32) <= 122) {
        rem = rem * 10000 + ((c | 32) - 87) * 100 + ((cB | 32) - 87);
        if (rem > TH) rem %= 97;
        i += 2;
        len += 2;
        if (len > 34) {
          bad = 1;
          const j = b.indexOf(10, i);
          i = j < 0 ? n : j + 1;
          break;
        }
        if (b[i] === 32) i++;
        continue;
      }
      rem = rem * 100 + ((c | 32) - 87);
      if (rem > TH) rem %= 97;
      i++;
      if (++len > 34) {
        bad = 1;
        const j = b.indexOf(10, i);
        i = j < 0 ? n : j + 1;
        break;
      }
    } else if (c === 32) {
      i++;
    } else if (c === 10) {
      i++;
      break;
    } else if (i >= n) {
      break;
    } else {
      bad = 1;
      const j = b.indexOf(10, i);
      i = j < 0 ? n : j + 1;
      break;
    }
  }

  out[o++] = c1; out[o++] = c2; out[o++] = 32;
  if (!bad && len >= 15 && ((rem % 97) * 27 + head) % 97 === 1) {
    out[o++] = 86; out[o++] = 65; out[o++] = 76;
    out[o++] = 73; out[o++] = 68; out[o++] = 10;
  } else {
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
  }
}

writeFileSync(outDir + '/' + name.slice(0, -2) + 'out', out.subarray(0, o));
