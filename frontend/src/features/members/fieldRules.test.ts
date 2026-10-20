import { formatPhone, isValidIdNumber, toE164 } from './fieldRules';

describe('member field rules', () => {
  it('turns local Sri Lankan mobiles and landlines into E.164', () => {
    expect(toE164('077 123 4567')).toBe('+94771234567');
    expect(toE164('011-250-0000')).toBe('+94112500000');
    expect(toE164('+94 81 222 3344')).toBe('+94812223344');
    expect(toE164('12345')).toBeNull();
    expect(toE164('0012345678')).toBeNull();
  });

  it('formats Sri Lankan numbers for display and back', () => {
    for (const e164 of ['+94771234567', '+94112500000']) {
      expect(toE164(formatPhone(e164))).toBe(e164);
    }
    expect(formatPhone('+4420712345678')).toBe('+4420712345678');
  });

  it('checks ID numbers per type, case-insensitively', () => {
    expect(isValidIdNumber('NIC', '941234567v')).toBe(true);
    expect(isValidIdNumber('NIC', '199412345678')).toBe(true);
    expect(isValidIdNumber('PASSPORT', 'n1234567')).toBe(true);
    expect(isValidIdNumber('DRIVING_LICENCE', 'B1234567')).toBe(true);
    expect(isValidIdNumber('DRIVING_LICENCE', '1234567')).toBe(false);
  });
});
