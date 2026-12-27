export interface UtrCheckState {
  valid: boolean;
  normalized: string;
  reason?: string;
}

export function validateUtrClient(raw: string): UtrCheckState {
  const normalized = (raw || '').replace(/\D/g, '');

  if (normalized.length < 12) {
    return { valid: false, normalized };
  }
  if (normalized.length > 12) {
    return {
      valid: false,
      normalized: normalized.slice(0, 12),
      reason: 'UPI UTR must be exactly 12 digits.',
    };
  }

  if (/^00/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'Invalid bank UTR (cannot start with 00).',
    };
  }

  if (/^(\d)\1{11}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'Dummy UTR rejected — all digits cannot be the same.',
    };
  }

  if (
    /^(\d{2})\1{5}$/.test(normalized) ||
    /^(\d{3})\1{3}$/.test(normalized) ||
    /^(\d{4})\1{2}$/.test(normalized) ||
    /^(\d{6})\1{1}$/.test(normalized)
  ) {
    return {
      valid: false,
      normalized,
      reason: 'Dummy UTR rejected — repeating number pattern detected.',
    };
  }

  let ascCount = 0;
  let descCount = 0;
  for (let i = 1; i < normalized.length; i++) {
    const prev = Number(normalized[i - 1]);
    const curr = Number(normalized[i]);
    if (curr === (prev + 1) % 10) ascCount += 1;
    if (curr === (prev + 9) % 10) descCount += 1;
  }
  if (ascCount >= 8 || descCount >= 8) {
    return {
      valid: false,
      normalized,
      reason: 'Dummy UTR rejected — sequential numbers are not valid transaction IDs.',
    };
  }

  if (/(\d)\1{5,}/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'This UTR looks invalid — too many repeated digits in a row.',
    };
  }

  const uniqueDigits = new Set(normalized.split('')).size;
  if (uniqueDigits < 4) {
    return {
      valid: false,
      normalized,
      reason: 'This UTR looks unrealistic — copy the exact 12-digit UTR from your UPI app.',
    };
  }

  return { valid: true, normalized };
}

export function formatUtrGroups(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}
