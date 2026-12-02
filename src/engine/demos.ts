import type { CustomTerm, ScanMode } from './types';

export interface DemoPreset {
  id: string;
  label: string;
  badge: string;
  mode: ScanMode;
  customTerms: CustomTerm[];
  rawInput: string;
  simulatedAiReply: string;
}

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: 'prod-env',
    label: 'Prod .env & Crash Log',
    badge: 'Engineering',
    mode: 'balanced',
    customTerms: [
      { id: 'demo-org-1', term: 'NexusPay', category: 'ORG' },
      { id: 'demo-proj-1', term: 'LedgerCore', category: 'PROJECT' },
    ],
    rawInput: `# NexusPay - LedgerCore Production Incident (2026-12-03)
DATABASE_URL=postgresql://svc_ledger:P@ss99#Prod!@10.24.18.92:5432/nexuspay_prod
STRIPE_SECRET_KEY=sk-live-94a8f2c71d0e4b6a8c3f1d9e2b5a7c0f
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
INTERNAL_WEBHOOK=https://billing-worker.prod.internal/v2/retry

[ERROR] Payout worker failed for merchant priya.sharma@merchantbank.com (+1-415-890-4421)
Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfOTQyMSIsIm9yZyI6Im5leHVzcGF5In0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
Fix the connection pool timeout without exposing credentials.`,
    simulatedAiReply: `Here is the safe fix for [ORG_1] ([PROJECT_1]):

1. **Rotate compromised credentials immediately** if logged in plaintext:
   - Replace [API_KEY_1] and [API_KEY_2].
   - Restrict [DB_URI_1] to TLS with \`sslmode=require\`.

2. **Increase pool timeout & retry backoff** for [INTERNAL_URL_1]:
\`\`\`ts
const pool = new Pool({
  connectionString: process.env.DATABASE_URL, // maps to [DB_URI_1]
  max: 25,
  connectionTimeoutMillis: 5000,
});
\`\`\`

3. **Notify affected contact** [EMAIL_1] ([PHONE_1]) once the [JWT_1] session is refreshed.`,
  },
  {
    id: 'sql-query',
    label: 'Proprietary SQL Query',
    badge: 'Data & SQL',
    mode: 'code_sql',
    customTerms: [{ id: 'demo-org-sql', term: 'FinVault', category: 'ORG' }],
    rawInput: `-- FinVault Q4 Risk Audit
SELECT m.merchant_id, m.email, k.pan_number, SUM(l.settlement_amount) AS total_payout
FROM prod_merchant_ledger l
JOIN kyc_verifications k ON k.merchant_id = l.merchant_id
JOIN enterprise_merchants m ON m.id = l.merchant_id
WHERE m.email = 'ops-lead@finvault.io'
  AND k.pan_number = 'ABCDE1234F'
  AND l.settlement_amount > 45000 USD
GROUP BY m.merchant_id, m.email, k.pan_number;`,
    simulatedAiReply: `To optimize the [ORG_1] query and avoid a full table scan on [TABLE_1]:

\`\`\`sql
CREATE INDEX CONCURRENTLY idx_ledger_merchant_amt
  ON [TABLE_1] (merchant_id, settlement_amount)
  WHERE settlement_amount > [AMOUNT_1];

SELECT m.merchant_id, m.email, k.pan_number, SUM(l.settlement_amount) AS total_payout
FROM [TABLE_1] l
INNER JOIN [TABLE_2] k ON k.merchant_id = l.merchant_id
INNER JOIN [TABLE_3] m ON m.id = l.merchant_id
WHERE m.email = '[EMAIL_1]'
  AND k.pan_number = '[GOV_ID_1]'
GROUP BY m.merchant_id, m.email, k.pan_number;
\`\`\``,
  },
  {
    id: 'client-email',
    label: 'Client Contract Email',
    badge: 'Business',
    mode: 'balanced',
    customTerms: [
      { id: 'demo-org-2', term: 'Vanguard Logistics', category: 'ORG' },
      { id: 'demo-person-1', term: 'Marcus Vance', category: 'PERSON' },
    ],
    rawInput: `Hi Marcus Vance,

Following up on the Vanguard Logistics renewal ($185,000 annual SLA):
- Primary billing contact: finance@vanguard-freight.com
- Escalation phone: +44 20 7946 0921
- Private staging portal: https://portal.staging.internal/contracts/vl-2026

Please draft a concise, polite reply confirming the $185,000 rate holds until Dec 15.`,
    simulatedAiReply: `Subject: Renewal Confirmation — [ORG_1] SLA

Hi [PERSON_1],

Thank you for your partnership with [ORG_1]. We are pleased to confirm that the proposed [AMOUNT_1] annual SLA rate remains locked until December 15.

I have copied [EMAIL_1] and noted [PHONE_1] for final sign-off via [INTERNAL_URL_1]. Please let us know if your team needs anything else before countersigning.

Best regards,
Account Team`,
  },
  {
    id: 'json-payload',
    label: 'JSON Webhook Payload',
    badge: 'API Debug',
    mode: 'code_sql',
    customTerms: [],
    rawInput: `{
  "event": "charge.succeeded",
  "companyName": "CloudCart Retail",
  "customerEmail": "alex.rivera@cloudcart.co",
  "ipAddress": "172.16.42.19",
  "webhookSecret": "whsec_9a8b7c6d5e4f3a2b1c0d9e8f",
  "amount": "$4,290.00",
  "internalTrace": "https://elk.corp.internal/trace/8821"
}`,
    simulatedAiReply: `Your webhook handler for [ORG_1] can validate the signature using [API_KEY_1] before processing [AMOUNT_1]:

\`\`\`ts
verifySignature(payload, headers['x-signature'], process.env.WEBHOOK_SECRET); // [API_KEY_1]
logger.info('Processed payment', {
  customer: '[EMAIL_1]',
  sourceIp: '[IP_1]',
  trace: '[INTERNAL_URL_1]',
});
\`\`\``,
  },
];
