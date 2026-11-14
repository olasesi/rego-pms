import { ApiError } from '../../src/common/utils/ApiError';
import { computeBox } from '../../src/modules/calibration/calibration.service';
import { annualSalaryOf, assertValidSalaryBand } from '../../src/modules/compensation/compensation.service';
import { isDocumentExpired } from '../../src/modules/documents/documents.service';
import {
  hashSecret,
  isPrivateHost,
  webhookSignature,
  webhookSubscribesTo,
} from '../../src/modules/integrations/integrations.service';
import { canViewAgendaItem } from '../../src/modules/oneOnOnes/oneOnOnes.service';
import { deriveAssignmentStatus } from '../../src/modules/onboarding/onboarding.service';
import {
  averageOf,
  calculateEnps,
  calculateParticipationRate,
} from '../../src/modules/surveys/surveys.service';
import { countWorkingDays } from '../../src/modules/timeOff/timeOff.service';

const expectApiError = (fn: () => unknown, statusCode: number, key: string): void => {
  try {
    fn();
    throw new Error('Expected the function to throw');
  } catch (err) {
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).statusCode).toBe(statusCode);
    expect((err as ApiError).translationKey).toBe(key);
  }
};

describe('calibration 9-box engine', () => {
  it('maps every performance × potential quadrant', () => {
    expect(computeBox(1, 1)).toBe('low_impact');
    expect(computeBox(1, 3)).toBe('inconsistent');
    expect(computeBox(1, 5)).toBe('high_potential');
    expect(computeBox(3, 1)).toBe('moderate_impact');
    expect(computeBox(3, 3)).toBe('core');
    expect(computeBox(3, 5)).toBe('risk');
    expect(computeBox(5, 1)).toBe('high_impact');
    expect(computeBox(5, 3)).toBe('high_performer');
    expect(computeBox(5, 5)).toBe('star');
  });

  it('uses the documented rating thresholds and treats missing ratings as moderate', () => {
    expect(computeBox(2, 3)).toBe('inconsistent');
    expect(computeBox(2.1, 3)).toBe('core');
    expect(computeBox(3.5, 3)).toBe('core');
    expect(computeBox(3.6, 3)).toBe('high_performer');
    expect(computeBox(null, null)).toBe('core');
  });
});

describe('time off working-day calculation', () => {
  it('counts weekdays inclusively', () => {
    expect(countWorkingDays('2026-11-16', '2026-11-20')).toBe(5);
    expect(countWorkingDays('2026-11-16', '2026-11-16')).toBe(1);
  });

  it('excludes weekends, dated holidays and recurring holidays', () => {
    expect(countWorkingDays('2026-11-21', '2026-11-22')).toBe(0);
    expect(countWorkingDays('2026-11-16', '2026-11-20', ['2026-11-18'])).toBe(4);
    expect(countWorkingDays('2026-11-16', '2026-11-20', [], ['11-18'])).toBe(4);
  });

  it('rejects invalid or reversed ranges with i18n error keys', () => {
    expectApiError(() => countWorkingDays('not-a-date', '2026-11-20'), 400, 'timeOff.invalidDates');
    expectApiError(() => countWorkingDays('2026-11-20', '2026-11-16'), 400, 'timeOff.invalidRange');
  });
});

describe('compensation rules', () => {
  it('accepts ordered salary bands and rejects inverted ones', () => {
    expect(() => assertValidSalaryBand(100, 150, 200)).not.toThrow();
    expect(() => assertValidSalaryBand(200, 150, 100)).toThrow(ApiError);
    expect(() => assertValidSalaryBand(100, 300, 200)).toThrow(ApiError);
    expect(() => assertValidSalaryBand(Number.NaN, 150, 200)).toThrow(ApiError);
  });

  it('annualises salary records and ignores other compensation types', () => {
    expect(
      annualSalaryOf([
        { type: 'salary', frequency: 'annual', amount: 100_000 },
        { type: 'salary', frequency: 'monthly', amount: 5_000 },
        { type: 'bonus', frequency: 'annual', amount: 10_000 },
      ]),
    ).toBe(160_000);
  });

  it('excludes one-off salary entries and rounds to cents', () => {
    expect(
      annualSalaryOf([
        { type: 'salary', frequency: 'one_time', amount: 9_999 },
        { type: 'salary', frequency: 'annual', amount: 10.005 },
      ]),
    ).toBe(10.01);
  });
});

describe('onboarding assignment progress', () => {
  it('derives pending, in-progress and completed states', () => {
    expect(deriveAssignmentStatus([], 'pending')).toBe('pending');
    expect(deriveAssignmentStatus(['pending'], 'pending')).toBe('pending');
    expect(deriveAssignmentStatus(['pending', 'completed'], 'pending')).toBe('in_progress');
    expect(deriveAssignmentStatus(['completed', 'skipped'], 'in_progress')).toBe('completed');
  });

  it('keeps a cancelled assignment cancelled until work resumes', () => {
    expect(deriveAssignmentStatus(['pending', 'pending'], 'cancelled')).toBe('cancelled');
    expect(deriveAssignmentStatus(['completed', 'pending'], 'cancelled')).toBe('in_progress');
  });
});

describe('document acknowledgement expiry', () => {
  const now = new Date('2026-11-14T12:00:00Z');

  it('treats missing and future due dates as active', () => {
    expect(isDocumentExpired(null, now)).toBe(false);
    expect(isDocumentExpired(undefined, now)).toBe(false);
    expect(isDocumentExpired('2026-11-15T00:00:00Z', now)).toBe(false);
    expect(isDocumentExpired(now, now)).toBe(false);
  });

  it('flags due dates strictly in the past', () => {
    expect(isDocumentExpired('2026-11-13T23:59:59Z', now)).toBe(true);
    expect(isDocumentExpired(new Date('2025-01-01T00:00:00Z'), now)).toBe(true);
  });
});

describe('integrations security helpers', () => {
  it('hashes API key secrets deterministically as SHA-256', () => {
    const digest = hashSecret('pms_example-secret');
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(hashSecret('pms_example-secret')).toBe(digest);
    expect(hashSecret('another-secret')).not.toBe(digest);
  });

  it('produces the documented HMAC-SHA256 webhook signature', () => {
    expect(webhookSignature('key', 'The quick brown fox jumps over the lazy dog')).toBe(
      'sha256=f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8',
    );
  });

  it('blocks private and loopback webhook targets', () => {
    for (const host of [
      'localhost',
      '127.0.0.1',
      '::1',
      'printer.local',
      '10.0.0.4',
      '192.168.1.9',
      '169.254.169.254',
      '172.16.0.1',
      '172.31.255.255',
    ]) {
      expect(isPrivateHost(host)).toBe(true);
    }
    for (const host of ['example.com', '8.8.8.8', '172.32.0.1', '172.15.0.1']) {
      expect(isPrivateHost(host)).toBe(false);
    }
  });

  it('matches exact and wildcard webhook subscriptions', () => {
    expect(webhookSubscribesTo(['goal.created'], 'goal.created')).toBe(true);
    expect(webhookSubscribesTo(['*'], 'leave.approved')).toBe(true);
    expect(webhookSubscribesTo(['goal.created'], 'leave.approved')).toBe(false);
    expect(webhookSubscribesTo(null, 'goal.created')).toBe(false);
    expect(webhookSubscribesTo(undefined, 'goal.created')).toBe(false);
  });
});

describe('survey analytics', () => {
  it('averages ratings with two-decimal precision', () => {
    expect(averageOf([])).toBeNull();
    expect(averageOf([1, 2])).toBe(1.5);
    expect(averageOf([1, 2, 2])).toBe(1.67);
  });

  it('calculates eNPS from promoters and detractors', () => {
    expect(calculateEnps([])).toBeNull();
    expect(calculateEnps([10, 10, 9])).toBe(100);
    expect(calculateEnps([0, 1, 2])).toBe(-100);
    expect(calculateEnps([10, 9, 8, 7])).toBe(50);
    expect(calculateEnps([10, 9, 8, 7, 6, 0])).toBe(0);
  });

  it('computes participation rates without dividing by zero', () => {
    expect(calculateParticipationRate(0, 0)).toBe(0);
    expect(calculateParticipationRate(5, 10)).toBe(50);
    expect(calculateParticipationRate(1, 3)).toBe(33.33);
  });
});

describe('one-on-one agenda privacy', () => {
  const base = {
    isPrivate: true,
    createdById: 7,
    managerId: 3,
    userId: 9,
    isAdmin: false,
    canManage: false,
  };

  it('always shows public agenda items', () => {
    expect(canViewAgendaItem({ ...base, isPrivate: false })).toBe(true);
  });

  it('shows private items to the author and the manager', () => {
    expect(canViewAgendaItem({ ...base, userId: 7 })).toBe(true);
    expect(canViewAgendaItem({ ...base, userId: 3 })).toBe(true);
  });

  it('shows private items to admins and managers with permission', () => {
    expect(canViewAgendaItem({ ...base, isAdmin: true })).toBe(true);
    expect(canViewAgendaItem({ ...base, canManage: true })).toBe(true);
  });

  it('hides private items from unrelated employees', () => {
    expect(canViewAgendaItem(base)).toBe(false);
    expect(canViewAgendaItem({ ...base, userId: null })).toBe(false);
  });
});
