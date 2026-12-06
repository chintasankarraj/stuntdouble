import { describe, expect, it } from 'vitest';
import { DEMO_PRESETS } from '../demos';
import { restoreText } from '../restorer';
import { scrubText } from '../scanner';
import { isValidIban, isValidLuhn, shannonEntropy } from '../validators';

describe('validators', () => {
  it('computes realistic Shannon entropy for random vs repetitive strings', () => {
    expect(shannonEntropy('aaaaaaaaaaaaaaaaaaaa')).toBe(0);
    expect(shannonEntropy('aB9$kL2#mP8!xQ4@zW7^')).toBeGreaterThan(4.0);
  });

  it('validates card numbers with Luhn checksum and rejects random digits', () => {
    expect(isValidLuhn('4532 0151 1283 0366')).toBe(true);
    expect(isValidLuhn('4532 0151 1283 0367')).toBe(false);
    expect(isValidLuhn('1111 1111 1111 1111')).toBe(false);
  });

  it('validates IBAN numbers via ISO 13616 MOD-97', () => {
    expect(isValidIban('DE89 3704 0044 0532 0130 00')).toBe(true);
    expect(isValidIban('DE89 3704 0044 0532 0130 01')).toBe(false);
  });
});

describe('scrubText & restoreText', () => {
  it('detects and masks credentials, DB URIs, PII, and custom org terms', () => {
    const raw = [
      'Org: AcmePay',
      'DB: postgresql://admin:secret@10.20.1.5:5432/prod',
      'Key: sk-live-94a8f2c71d0e4b6a8c3f1d9e2b5a7c0f',
      'Email: alice@acmepay.com',
      'Contact again: alice@acmepay.com',
    ].join('\n');

    const res = scrubText(raw, {
      mode: 'balanced',
      customTerms: [{ id: '1', term: 'AcmePay', category: 'ORG' }],
    });

    expect(res.sanitizedText).not.toContain('AcmePay');
    expect(res.sanitizedText).not.toContain('secret@10.20.1.5');
    expect(res.sanitizedText).not.toContain('sk-live-');
    expect(res.sanitizedText).not.toContain('alice@acmepay.com');

    // Bijective reuse: alice@acmepay.com appears twice with same token
    const emailMatches = res.sanitizedText.match(/\[EMAIL_1\]/g);
    expect(emailMatches).toHaveLength(2);
    expect(res.vault.some((v) => v.token === '[ORG_1]' && v.rawValue === 'AcmePay')).toBe(true);
    expect(res.vault.some((v) => v.token === '[DB_URI_1]')).toBe(true);
    expect(res.vault.some((v) => v.token === '[API_KEY_1]')).toBe(true);
  });

  it('masks SQL table identifiers in code_sql mode without eating SQL keywords', () => {
    const sql =
      'SELECT u.id FROM prod_customer_orders u JOIN billing_invoices b ON b.user_id = u.id;';
    const res = scrubText(sql, { mode: 'code_sql', customTerms: [] });

    expect(res.sanitizedText).toContain('FROM [TABLE_1]');
    expect(res.sanitizedText).toContain('JOIN [TABLE_2]');
    expect(res.sanitizedText).not.toContain('prod_customer_orders');
    expect(res.sanitizedText).not.toContain('billing_invoices');
  });

  it('respects disabledValues without scrambling existing tokens', () => {
    const raw = 'Email alice@acme.com and IP 10.0.0.5';
    const first = scrubText(raw, { mode: 'balanced', customTerms: [] });
    const second = scrubText(raw, {
      mode: 'balanced',
      customTerms: [],
      disabledValues: new Set(['10.0.0.5']),
      existingVault: first.vault,
    });

    expect(second.sanitizedText).toContain('[EMAIL_1]');
    expect(second.sanitizedText).toContain('10.0.0.5');
  });

  it('forgivingly restores lowercase, spaced, and bracketless tokens without partial collisions', () => {
    const vault = Array.from({ length: 10 }, (_, idx) => ({
      token: `[ORG_${idx + 1}]`,
      rawValue: `Company_${idx + 1}`,
      category: 'ORG' as const,
      reason: 'Custom',
      count: 1,
      enabled: true,
      source: 'manual' as const,
    }));

    const aiReply = 'Compare [org_1], [ ORG_10 ], and ORG_2 against [ORG_99] and [ERROR_500].';
    const restored = restoreText(aiReply, vault);

    expect(restored.restoredText).toBe(
      'Compare Company_1, Company_10, and Company_2 against [ORG_99] and [ERROR_500].'
    );
    expect(restored.matchedCount).toBe(3);
    // [ERROR_500] should NOT trigger a false-positive unmatched warning
    expect(restored.unmatchedTokens).toEqual(['[ORG_99]']);
  });

  it('deduplicates case-variants of custom terms and avoids double-masking tokens or MAX_TOKENS', () => {
    const raw =
      'NexusPay and nexuspay use MAX_TOKENS=4096 and GITHUB_TOKEN=ghp_1234567890abcdefghij123456';
    const first = scrubText(raw, {
      mode: 'balanced',
      customTerms: [{ id: '1', term: 'NexusPay', category: 'ORG' }],
    });

    expect(first.sanitizedText).toContain('[ORG_1] and [ORG_1]');
    expect(first.sanitizedText).toContain('MAX_TOKENS=4096');
    expect(first.sanitizedText).toContain('GITHUB_TOKEN=[API_KEY_1]');

    // Re-scanning SQL with existing [TABLE_1] token should not double-mask it
    const alreadyMasked = scrubText('SELECT * FROM [TABLE_1];', {
      mode: 'code_sql',
      customTerms: [],
    });
    expect(alreadyMasked.sanitizedText).toBe('SELECT * FROM [TABLE_1];');
  });

  it('catches UUIDs in strict mode', () => {
    const uuid = '550e8400-e29b-41d4-a716-446655440000';
    const strictRes = scrubText(`tenant=${uuid}`, { mode: 'strict', customTerms: [] });
    expect(strictRes.sanitizedText).toBe('tenant=[SECRET_1]');
  });

  it('masks IPv6, IBANs, and comma-joined SQL tables without catching timestamps', () => {
    const raw = [
      'Time 12:30:45 on host 2001:0db8:85a3::8a2e:0370:7334 (loopback ::1)',
      'Wire to DE89 3704 0044 0532 0130 00',
      'SELECT * FROM prod_orders o, prod_customers c WHERE o.id = c.id;',
    ].join('\n');
    const res = scrubText(raw, { mode: 'code_sql', customTerms: [] });

    expect(res.sanitizedText).toContain('Time 12:30:45');
    expect(res.sanitizedText).toContain('(loopback ::1)');
    expect(res.sanitizedText).toContain('host [IP_1]');
    expect(res.sanitizedText).toContain('Wire to [GOV_ID_1]');
    expect(res.sanitizedText).toContain('FROM [TABLE_1] o, [TABLE_2] c');
  });

  it('masks local OS usernames inside Windows and macOS/Linux stack trace paths', () => {
    const raw =
      'Error at C:\\Users\\priya.sharma\\repos\\app.ts:42 and /Users/rohan.mehta/work/main.py:9 (docs https://example.com/Users/john/profile)';
    const res = scrubText(raw, { mode: 'balanced', customTerms: [] });

    expect(res.sanitizedText).toBe(
      'Error at C:\\Users\\[PERSON_1]\\repos\\app.ts:42 and /Users/[PERSON_2]/work/main.py:9 (docs https://example.com/Users/john/profile)'
    );
  });

  it('strips leading prepositions/determiners from corporate-suffix organizations', () => {
    const raw = 'Our Horizon Cloud Systems checkout crashed at Meridian Labs while The Bank waited.';
    const res = scrubText(raw, { mode: 'balanced', customTerms: [] });

    expect(res.sanitizedText).toBe(
      'Our [ORG_1] checkout crashed at [ORG_2] while The Bank waited.'
    );
  });

  it('round-trips all built-in demo presets with zero unmatched tokens', () => {
    for (const preset of DEMO_PRESETS) {
      const scrubbed = scrubText(preset.rawInput, {
        mode: preset.mode,
        customTerms: preset.customTerms,
      });
      const restored = restoreText(preset.simulatedAiReply, scrubbed.vault);

      expect(restored.unmatchedTokens).toEqual([]);
      expect(restored.matchedCount).toBeGreaterThan(0);
      expect(restored.restoredText).not.toMatch(/\[[A-Z_]+_\d+\]/);
    }
  });
});
