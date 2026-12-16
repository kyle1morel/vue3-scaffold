import { formatDate, formatDateFilename, formatDateLong, formatDateOnly } from '@/utils/formatters';

// Mocks

// Fixtures

// Mount

// Tests

describe('formatters.ts', () => {
  describe('formatDate', () => {
    it('returns the expected date format', () => {
      expect(formatDate(new Date(2023, 10, 1).toISOString())).toEqual('November 1, 2023');
    });

    it('returns empty string if given no value', () => {
      expect(formatDate('')).toEqual('');
    });

    it('returns empty string if given invalid format', () => {
      expect(formatDate('asd')).toEqual('');
    });
  });

  describe('formatDateLong', () => {
    it('returns the expected date format', () => {
      expect(formatDateLong(new Date(2023, 10, 1, 0, 0, 0).toISOString())).toEqual('November 1 2023, 12:00:00 AM');
    });
  });

  describe('formatDateFilename', () => {
    it('returns the expected filename-friendly format if given a valid date', () => {
      const dateStr = new Date(2023, 10, 1, 0, 0, 0).toISOString();

      expect(formatDateFilename(dateStr)).toEqual('2023-11-01_0000');
    });
  });

  describe('formatDateOnly', () => {
    it('returns the expected date format if given a valid date only string', () => {
      expect(formatDateOnly('2025-11-28')).toEqual('November 28, 2025');
    });

    it('strips leading zeros from the day component', () => {
      expect(formatDateOnly('2025-01-05')).toEqual('January 5, 2025');
    });

    it.each([
      ['null', null],
      ['undefined', undefined],
      ['an empty string', ''],
      ['text', 'not-a-date'],
      ['slashes', '2025/11/28'],
      ['a one digit month', '2025-1-05'],
      ['a month over 12', '2025-13-05'],
      ['month 00', '2025-00-01'],
      ['day 00', '2025-01-00'],
      ['a day the month does not have', '2025-04-31'],
      ['a time', '2025-11-28T12:00:00'],
      ['trailing whitespace', '2025-11-28 ']
    ])('returns an empty string for %s', (_, value) => {
      expect(formatDateOnly(value)).toEqual('');
    });

    it('returns leap years correctly', () => {
      expect(formatDateOnly('2024-02-29')).toEqual('February 29, 2024');
      expect(formatDateOnly('2025-02-29')).toEqual(''); // Invalid date
    });
  });
});
