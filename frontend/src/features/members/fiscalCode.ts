import { httpClient } from '@core/api/httpClient';

export interface ProvinceOption {
  sigla: string;
  name: string;
}

const VOWELS = 'AEIOU';
const MONTH_CODES = ['A', 'B', 'C', 'D', 'E', 'H', 'L', 'M', 'P', 'R', 'S', 'T'];
const ODD_VALUES: Record<string, number> = {
  '0': 1, '1': 0, '2': 5, '3': 7, '4': 9, '5': 13, '6': 15, '7': 17, '8': 19, '9': 21,
  A: 1, B: 0, C: 5, D: 7, E: 9, F: 13, G: 15, H: 17, I: 19, J: 21,
  K: 2, L: 4, M: 18, N: 20, O: 11, P: 3, Q: 6, R: 8, S: 12, T: 14,
  U: 16, V: 10, W: 22, X: 25, Y: 24, Z: 23,
};

const placeCache = new Map<string, string | null>();

function fiscalPart(value: string, isName: boolean): string {
  const letters = value.toUpperCase().replace(/[^A-Z]/g, '');
  const consonants = [...letters].filter((ch) => !VOWELS.includes(ch)).join('');
  const vowels = [...letters].filter((ch) => VOWELS.includes(ch)).join('');
  const source =
    isName && consonants.length >= 4
      ? consonants[0]! + consonants[2]! + consonants[3]!
      : `${consonants}${vowels}XXX`;
  return source.slice(0, 3);
}

function isCadastralCode(token: string): boolean {
  return /^[A-Z][0-9A-Z]{3}$/.test(token) && /\d/.test(token);
}

function extractLocalCadastralCode(value: string): string | null {
  const trimmed = value.toUpperCase().trim();
  if (isCadastralCode(trimmed)) return trimmed;
  const tokens = trimmed.replace(/[^A-Z0-9]/g, ' ').split(/\s+/).filter(Boolean);
  for (const t of tokens) {
    if (isCadastralCode(t)) return t;
  }
  return null;
}

export async function fetchProvinces(): Promise<ProvinceOption[]> {
  return httpClient.get<ProvinceOption[]>('/api/municipalities/provinces');
}

export async function resolveBirthPlaceCode(place: string, province?: string): Promise<string | null> {
  const local = extractLocalCadastralCode(place);
  if (local) return local;
  if (place.trim().length < 2) return null;

  const prov = (province ?? '').trim().toUpperCase();
  const key = `${place.trim().toLowerCase()}|${prov}`;
  if (placeCache.has(key)) return placeCache.get(key) ?? null;

  try {
    const q = new URLSearchParams({ place: place.trim() });
    if (prov) q.set('province', prov);
    const res = await httpClient.get<{ cadastralCode: string }>(`/api/municipalities/lookup?${q.toString()}`);
    placeCache.set(key, res.cadastralCode);
    return res.cadastralCode;
  } catch {
    placeCache.set(key, null);
    return null;
  }
}

export async function calculateFiscalCode(input: {
  firstName?: string;
  lastName?: string;
  birthDate?: string;
  birthPlace?: string;
  birthProvince?: string;
  sex?: string;
}): Promise<string | null> {
  const { firstName, lastName, birthDate, birthPlace, birthProvince, sex } = input;
  if (!firstName?.trim() || !lastName?.trim() || !birthDate || !birthPlace?.trim() || !sex) {
    return null;
  }
  const parts = birthDate.split('-');
  if (parts.length !== 3) return null;
  const year = parts[0]!.slice(-2);
  const monthIdx = Number(parts[1]) - 1;
  const dayNum = Number(parts[2]);
  const monthCode = MONTH_CODES[monthIdx];
  if (!monthCode || Number.isNaN(dayNum)) return null;

  const normSex = sex.trim().charAt(0).toUpperCase();
  if (normSex !== 'M' && normSex !== 'F') return null;

  const cadastral = await resolveBirthPlaceCode(birthPlace, birthProvince);
  if (!cadastral) return null;

  const dayCode = String(normSex === 'F' ? dayNum + 40 : dayNum).padStart(2, '0');
  const partial =
    fiscalPart(lastName, false) + fiscalPart(firstName, true) + year + monthCode + dayCode + cadastral;

  let total = 0;
  for (let i = 0; i < partial.length; i++) {
    const ch = partial[i]!;
    total +=
      i % 2 === 0
        ? (ODD_VALUES[ch] ?? 0)
        : /[0-9]/.test(ch)
          ? Number(ch)
          : ch.charCodeAt(0) - 65;
  }
  const check = String.fromCharCode(65 + (total % 26));
  return `${partial}${check}`;
}

export function calculateCertificateExpiry(issuedDate: string): string {
  if (!issuedDate) return '';
  const d = new Date(`${issuedDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}
