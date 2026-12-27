export interface UtrValidationResult {
  valid: boolean;
  reason?: string;
  normalized: string;
}

/**
 * Validates a 12-digit Indian UPI UTR / RRN (Reference Retrieval Number)
 * and rejects obvious random/fake/dummy patterns (all-same digits,
 * sequential runs, repeating blocks, leading zeros, very low entropy).
 */
export function validateUtrFormat(raw: string): UtrValidationResult {
  const normalized = (raw || '').replace(/\D/g, '');

  if (normalized.length !== 12) {
    return {
      valid: false,
      normalized,
      reason: 'UPI UTR / RRN must be exactly 12 digits (found on your payment receipt).',
    };
  }

  // Reject leading double zeros (real NPCI RRNs start with year digit / bank code 1-9)
  if (/^00/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'This does not look like a valid bank UTR (cannot start with 00).',
    };
  }

  // Reject all identical digits (e.g., 111111111111, 999999999999)
  if (/^(\d)\1{11}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'Dummy UTR rejected — all digits cannot be the same.',
    };
  }

  // Reject simple repeating 2, 3, 4, or 6 digit patterns (e.g., 121212121212, 123412341234)
  if (/^(\d{2})\1{5}$/.test(normalized) || /^(\d{3})\1{3}$/.test(normalized) || /^(\d{4})\1{2}$/.test(normalized) || /^(\d{6})\1{1}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'Dummy UTR rejected — repeating number pattern detected.',
    };
  }

  // Reject ascending or descending consecutive sequences (e.g., 123456789012, 987654321098)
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

  // Reject runs of 6 or more identical digits in a row (e.g., 450000001234)
  if (/(\d)\1{5,}/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'This UTR looks invalid — too many repeated digits in a row.',
    };
  }

  // Require at least 4 distinct digits for realistic bank RRN entropy
  const uniqueDigits = new Set(normalized.split('')).size;
  if (uniqueDigits < 4) {
    return {
      valid: false,
      normalized,
      reason: 'This UTR looks unrealistic — please copy the exact 12-digit UTR from your UPI app.',
    };
  }

  return { valid: true, normalized };
}
