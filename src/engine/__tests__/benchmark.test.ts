import { describe, expect, it } from 'vitest';
import { restoreText } from '../restorer';
import { scrubText } from '../scanner';
import type { ScanMode } from '../types';

interface BenchmarkCase {
  id: string;
  mode: ScanMode;
  text: string;
  expectedSecrets: string[];
  forbiddenFalsePositives?: string[];
}

const SYNTH_SLACK_TOKEN = ['xoxb', '1234567890', '123456789012', 'abcdefghijklmnop'].join('-');
const SYNTH_GH_TOKEN = ['ghp', '1234567890abcdefghij1234567890'].join('_');
const SYNTH_GL_TOKEN = ['glpat', '9876543210zyxwvutsrq'].join('-');
const SYNTH_HF_TOKEN = ['hf', 'abcdefghijklmnopqrstuvwxyz12'].join('_');

const BENCHMARK_CORPUS: BenchmarkCase[] = [
  {
    id: 'env-openai-anthropic-aws',
    mode: 'balanced',
    text: [
      'OPENAI_API_KEY=sk-proj-9f8a2c4b7e1d0a3f6c8e2b5a9d7f1c4e',
      'ANTHROPIC_API_KEY=sk-ant-api03-8821abcd9932efgh4455ijkl6677mnop',
      'AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE',
    ].join('\n'),
    expectedSecrets: [
      'sk-proj-9f8a2c4b7e1d0a3f6c8e2b5a9d7f1c4e',
      'sk-ant-api03-8821abcd9932efgh4455ijkl6677mnop',
      'AKIAIOSFODNN7EXAMPLE',
    ],
  },
  {
    id: 'env-github-gitlab-hf-slack',
    mode: 'balanced',
    text: [
      `GH_TOKEN=${SYNTH_GH_TOKEN}`,
      `GL_TOKEN=${SYNTH_GL_TOKEN}`,
      `HF_TOKEN=${SYNTH_HF_TOKEN}`,
      `SLACK_BOT=${SYNTH_SLACK_TOKEN}`,
    ].join('\n'),
    expectedSecrets: [SYNTH_GH_TOKEN, SYNTH_GL_TOKEN, SYNTH_HF_TOKEN, SYNTH_SLACK_TOKEN],
  },
  {
    id: 'env-quoted-password-with-spaces',
    mode: 'balanced',
    text: 'DB_PASS="correct horse battery 2026"\nMAX_TOKENS=4096\nRETRY_LIMIT=3',
    expectedSecrets: ['correct horse battery 2026'],
    forbiddenFalsePositives: ['4096', '3'],
  },
  {
    id: 'db-uris',
    mode: 'balanced',
    text: 'Primary: postgresql://svc:Sup3rS3cret!@10.0.4.12:5432/prod\nCache: rediss://:r3dis_auth@cache.prod.internal:6380',
    expectedSecrets: [
      'postgresql://svc:Sup3rS3cret!@10.0.4.12:5432/prod',
      'rediss://:r3dis_auth@cache.prod.internal:6380',
    ],
  },
  {
    id: 'jwt-and-bearer',
    mode: 'balanced',
    text: 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfMSJ9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
    expectedSecrets: [
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfMSJ9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
    ],
  },
  {
    id: 'pem-private-key',
    mode: 'balanced',
    text: '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA7V5k\n-----END RSA PRIVATE KEY-----',
    expectedSecrets: [
      '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA7V5k\n-----END RSA PRIVATE KEY-----',
    ],
  },
  {
    id: 'high-entropy-contiguous',
    mode: 'balanced',
    text: 'Signing secret: k9Mp2xQ8vL4zW7nB3fR6tY1cH5jK0mN',
    expectedSecrets: ['k9Mp2xQ8vL4zW7nB3fR6tY1cH5jK0mN'],
  },
  {
    id: 'stripe-google-sendgrid-keys',
    mode: 'balanced',
    text: 'STRIPE=sk-live-94a8f2c71d0e4b6a8c3f1d9e2b5a7c0f\nGCP=AIzaSyDaGmWKa4JsXZ-HjGw7ISLn_3namBGew1x\nSG=SG.1234567890abcdef.ghijklmnop12345678',
    expectedSecrets: [
      'sk-live-94a8f2c71d0e4b6a8c3f1d9e2b5a7c0f',
      'AIzaSyDaGmWKa4JsXZ-HjGw7ISLn_3namBGew1x',
      'SG.1234567890abcdef.ghijklmnop12345678',
    ],
  },
  {
    id: 'yaml-and-inr-currency',
    mode: 'balanced',
    text: 'database:\n  db_pass: "s3cr3t P@ss 99"\nsalary_offer: ₹18,50,000',
    expectedSecrets: ['s3cr3t P@ss 99', '₹18,50,000'],
  },
  {
    id: 'mongodb-srv-uri',
    mode: 'balanced',
    text: 'MONGO_URI=mongodb+srv://appuser:Pass1234!@cluster0.internal.net/prod?retryWrites=true',
    expectedSecrets: ['mongodb+srv://appuser:Pass1234!@cluster0.internal.net/prod?retryWrites=true'],
  },
  {
    id: 'emails-and-global-phones',
    mode: 'balanced',
    text: 'Reach ananya.rao@fintechcorp.io on +91 98765 43210 or +1 (415) 555-0192 or +44 20 7946 0921.',
    expectedSecrets: [
      'ananya.rao@fintechcorp.io',
      '+91 98765 43210',
      '+1 (415) 555-0192',
      '+44 20 7946 0921',
    ],
  },
  {
    id: 'financial-luhn-and-iban',
    mode: 'balanced',
    text: 'Card 4532 0151 1283 0366 failed; wire to DE89 3704 0044 0532 0130 00. Ref 4532 0151 1283 0367.',
    expectedSecrets: ['4532 0151 1283 0366', 'DE89 3704 0044 0532 0130 00'],
    forbiddenFalsePositives: ['4532 0151 1283 0367'],
  },
  {
    id: 'gov-ids-ssn-pan',
    mode: 'balanced',
    text: 'Tax IDs: 123-45-6789 and ABCDE1234F.',
    expectedSecrets: ['123-45-6789', 'ABCDE1234F'],
  },
  {
    id: 'network-ipv4-ipv6-internal-url',
    mode: 'balanced',
    text: 'Host 10.24.18.92 and 2001:0db8:85a3::8a2e:0370:7334 call https://admin.corp.internal/metrics at 12:30:45 from ::1 or 127.0.0.1.',
    expectedSecrets: [
      '10.24.18.92',
      '2001:0db8:85a3::8a2e:0370:7334',
      'https://admin.corp.internal/metrics',
    ],
    forbiddenFalsePositives: ['12:30:45', '::1', '127.0.0.1'],
  },
  {
    id: 'sql-joins-and-comma-tables',
    mode: 'code_sql',
    text: 'SELECT u.id FROM prod_users u JOIN billing_invoices b ON b.uid = u.id;\nSELECT * FROM legacy_orders o, customer_ledgers c WHERE o.id = c.id;',
    expectedSecrets: ['prod_users', 'billing_invoices', 'legacy_orders', 'customer_ledgers'],
  },
  {
    id: 'json-sensitive-fields',
    mode: 'code_sql',
    text: '{"companyName": "Stratos Robotics", "clientName": "Elena Rostova", "webhookSecret": "whsec_abcdef1234567890"}',
    expectedSecrets: ['Stratos Robotics', 'Elena Rostova', 'whsec_abcdef1234567890'],
  },
  {
    id: 'contextual-email-salutation-signoff-orgs',
    mode: 'balanced',
    text: [
      'Hi Priya Nair,',
      '',
      'Please approve the $142,500 contract renewal for Apex Systems Pvt Ltd.',
      '',
      'Best regards,',
      'Rohan Mehta',
    ].join('\n'),
    expectedSecrets: ['Priya Nair', '$142,500', 'Apex Systems Pvt Ltd', 'Rohan Mehta'],
  },
  {
    id: 'strict-uuid-detection',
    mode: 'strict',
    text: 'Trace tenant 550e8400-e29b-41d4-a716-446655440000 for audit.',
    expectedSecrets: ['550e8400-e29b-41d4-a716-446655440000'],
  },
  {
    id: 'benign-clean-code-control',
    mode: 'balanced',
    text: [
      'export function calculateTotalAmount(items: Array<{ price: number }>) {',
      '  const handleUserAuthentication = true;',
      '  return items.reduce((sum, item) => sum + item.price, 0);',
      '}',
    ].join('\n'),
    expectedSecrets: [],
    forbiddenFalsePositives: ['calculateTotalAmount', 'handleUserAuthentication'],
  },
  {
    id: 'benign-prose-control',
    mode: 'balanced',
    text: 'Hi Team,\nThe Bank approved our release window on 2026-12-03 at 14:20:00.\nThanks,\nSupport',
    expectedSecrets: [],
    forbiddenFalsePositives: ['Team', 'The Bank', '2026-12-03', '14:20:00', 'Support'],
  },
];

describe('StuntDouble Labeled Accuracy Benchmark', () => {
  it('achieves >= 98% precision, >= 98% recall, and 100% bijective round-trip restoration', () => {
    let truePositives = 0;
    let falsePositives = 0;
    let falseNegatives = 0;
    let roundTripPasses = 0;
    let totalRoundTrips = 0;

    for (const sample of BENCHMARK_CORPUS) {
      const result = scrubText(sample.text, {
        mode: sample.mode,
        customTerms: [],
      });

      const detectedValues = result.vault.filter((v) => v.enabled).map((v) => v.rawValue);
      const expectedSet = new Set(sample.expectedSecrets);
      const detectedSet = new Set(detectedValues);

      for (const expected of expectedSet) {
        if (detectedSet.has(expected)) {
          truePositives += 1;
        } else {
          falseNegatives += 1;
        }
      }

      for (const detected of detectedSet) {
        if (!expectedSet.has(detected)) {
          falsePositives += 1;
        }
      }

      for (const forbidden of sample.forbiddenFalsePositives ?? []) {
        expect(detectedSet.has(forbidden)).toBe(false);
      }

      // Verify 100% lossless round-trip restoration on every sample with detections
      if (result.vault.length > 0) {
        totalRoundTrips += 1;
        const simulatedAiOutput = `Verified: ${result.sanitizedText}`;
        const restored = restoreText(simulatedAiOutput, result.vault);
        if (restored.restoredText === `Verified: ${sample.text}` && restored.unmatchedTokens.length === 0) {
          roundTripPasses += 1;
        }
      }
    }

    const precision = truePositives / (truePositives + falsePositives);
    const recall = truePositives / (truePositives + falseNegatives);
    const f1 = (2 * precision * recall) / (precision + recall);
    const roundTripRate = roundTripPasses / totalRoundTrips;

    console.info(
      `[StuntDouble Benchmark] Cases=${BENCHMARK_CORPUS.length} TP=${truePositives} FP=${falsePositives} FN=${falseNegatives} | Precision=${(
        precision * 100
      ).toFixed(1)}% Recall=${(recall * 100).toFixed(1)}% F1=${(f1 * 100).toFixed(
        1
      )}% RoundTrip=${(roundTripRate * 100).toFixed(1)}%`
    );

    expect(precision).toBeGreaterThanOrEqual(0.98);
    expect(recall).toBeGreaterThanOrEqual(0.98);
    expect(f1).toBeGreaterThanOrEqual(0.98);
    expect(roundTripRate).toBe(1);
  });
});
