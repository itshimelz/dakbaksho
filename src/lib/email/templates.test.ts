import assert from 'node:assert/strict';
import test from 'node:test';
import { formatResendHttpError } from '@/lib/email/resend';
import {
  ADMIN_EMAIL_TEMPLATE_IDS,
  ADMIN_EMAIL_TEMPLATE_PRESETS,
  buildAdminCustomEmail,
  buildPasswordResetEmail,
  buildVerificationEmail,
  buildWelcomeEmail,
  escapeHtml,
  normalizeGreetingName,
  sanitizeEmailUrl,
} from '@/lib/email/templates';

test('escapeHtml neutralizes HTML and attribute characters', () => {
  assert.equal(
    escapeHtml('<script>"test"&\'x\'</script>'),
    '&lt;script&gt;&quot;test&quot;&amp;&#39;x&#39;&lt;/script&gt;'
  );
});

test('sanitizeEmailUrl allows http/https and blocks javascript/data URLs', () => {
  assert.equal(
    sanitizeEmailUrl('https://dakbaksho.org/api/auth/verify-email?token=abc'),
    'https://dakbaksho.org/api/auth/verify-email?token=abc'
  );
  assert.equal(sanitizeEmailUrl('javascript:alert(1)'), 'https://dakbaksho.org');
  assert.equal(sanitizeEmailUrl('data:text/html,hi'), 'https://dakbaksho.org');
  assert.equal(sanitizeEmailUrl('not-a-url'), 'https://dakbaksho.org');
});

test('buildVerificationEmail escapes name and includes CTA and plain-text link', () => {
  const url = 'https://dakbaksho.org/api/auth/verify-email?token=tok_123';
  const msg = buildVerificationEmail({ name: 'Rahat<b>', verificationUrl: url });
  assert.ok(msg.subject.length > 0);
  assert.ok(msg.html.includes('Rahat&lt;b&gt;'));
  assert.ok(msg.html.includes(url));
  assert.ok(msg.text.includes(url));
});

test('normalizeGreetingName keeps only the first name and falls back cleanly', () => {
  assert.equal(normalizeGreetingName('Rahat H. Himel'), 'Rahat');
  assert.equal(normalizeGreetingName('  মেজবাহুর   রহমান '), 'মেজবাহুর');
  assert.equal(normalizeGreetingName(''), 'বন্ধু');
  assert.equal(normalizeGreetingName(null), 'বন্ধু');
  const msg = buildWelcomeEmail({ name: 'Rahat H. Himel', poBoxCode: 'BD-1000-ABCDE' });
  assert.ok(msg.html.includes('প্রিয় Rahat,'));
  assert.ok(!msg.html.includes('Himel'));
});

test('buildPasswordResetEmail rejects unsafe URLs and preserves plain-text fallback', () => {
  const msg = buildPasswordResetEmail({ name: null, resetUrl: 'javascript:evil()' });
  assert.ok(!msg.html.includes('javascript:'));
  assert.ok(msg.html.includes('https://dakbaksho.org'));
  assert.ok(msg.text.includes('বন্ধু'));
});

test('buildWelcomeEmail includes PO Box callout when provided', () => {
  const msg = buildWelcomeEmail({
    name: 'Nadia',
    poBoxCode: 'BD-1209-CD5G6',
    appUrl: 'https://dakbaksho.org',
  });
  assert.ok(msg.html.includes('BD-1209-CD5G6'));
  assert.ok(msg.text.includes('BD-1209-CD5G6'));
  assert.ok(msg.html.includes('dakbaksho.org'));
});

test('automated email templates do not instruct users to reply', () => {
  const samples = [
    buildVerificationEmail({ name: 'A', verificationUrl: 'https://dakbaksho.org/verify' }),
    buildPasswordResetEmail({ name: 'A', resetUrl: 'https://dakbaksho.org/reset' }),
    buildWelcomeEmail({ name: 'A', poBoxCode: 'BD-1000-ABCDE' }),
  ];
  for (const msg of samples) {
    assert.ok(!msg.html.includes('উত্তর দিন'));
    assert.ok(!msg.text.includes('উত্তর দিন'));
    assert.ok(!msg.html.includes('রিপ্লাই দিন'));
    assert.ok(!msg.text.includes('রিপ্লাই দিন'));
    assert.ok(msg.html.includes('রিপ্লাই দেওয়া যাবে না'));
    assert.ok(msg.text.includes('রিপ্লাই দেওয়া যাবে না'));
  }
});

test('buildAdminCustomEmail escapes dynamic body, respects no-reply, and handles optional CTA', () => {
  const msg = buildAdminCustomEmail({
    templateId: 'announcement',
    subject: 'New Stamp Release',
    greetingName: 'Rahat',
    body: 'First <script>alert(1)</script> line.\n\nSecond line.',
    ctaLabel: 'Open Desk',
    ctaUrl: 'https://dakbaksho.org/collection',
  });
  assert.ok(!msg.html.includes('<script>'));
  assert.ok(msg.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(msg.html.includes('https://dakbaksho.org/collection'));
  assert.ok(msg.html.includes('রিপ্লাই দেওয়া যাবে না'));
  assert.ok(msg.text.includes('Second line.'));
});

test('all email templates render the red pillar box crest instead of the envelope glyph', () => {
  const presetMessages = ADMIN_EMAIL_TEMPLATE_PRESETS.map((preset) =>
    buildAdminCustomEmail({
      templateId: preset.id,
      subject: preset.subject,
      body: preset.body,
      ctaLabel: preset.ctaLabel,
      ctaUrl: preset.ctaUrl,
    })
  );
  assert.deepEqual(
    ADMIN_EMAIL_TEMPLATE_PRESETS.map((preset) => preset.id),
    [...ADMIN_EMAIL_TEMPLATE_IDS]
  );
  const samples = [
    buildVerificationEmail({ name: 'A', verificationUrl: 'https://dakbaksho.org/verify' }),
    buildPasswordResetEmail({ name: 'A', resetUrl: 'https://dakbaksho.org/reset' }),
    buildWelcomeEmail({ name: 'A', poBoxCode: 'BD-1000-ABCDE' }),
    ...presetMessages,
  ];
  for (const msg of samples) {
    assert.ok(msg.html.includes('https://dakbaksho.org/assets/images/pillar-postbox-email.png'));
    assert.ok(!msg.html.includes('&#9993;'));
    assert.ok(!msg.html.includes('উত্তর দিন'));
    assert.ok(!msg.text.includes('উত্তর দিন'));
    assert.ok(!msg.html.includes('রিপ্লাই দিন'));
    assert.ok(!msg.text.includes('রিপ্লাই দিন'));
    assert.ok(!msg.html.includes('যাচাই'));
    assert.ok(msg.html.includes('রিপ্লাই দেওয়া যাবে না'));
  }
  for (const preset of ADMIN_EMAIL_TEMPLATE_PRESETS) {
    if (preset.ctaUrl) {
      assert.ok(preset.ctaUrl.startsWith('https://dakbaksho.org'));
    }
    assert.ok(!preset.body.includes('ডাকবাক্স'));
  }
  const styled = buildVerificationEmail({
    name: 'Rahat',
    verificationUrl: 'https://dakbaksho.org/verify-email',
  });
  assert.ok(styled.html.includes('#86201D'));
  assert.ok(styled.html.includes('#4D100E'));
  assert.ok(styled.html.includes('#FAF4E8'));
  assert.ok(styled.html.includes('text-transform:uppercase'));
  assert.ok(!styled.html.includes('#C41E1E'));
});

test('formatResendHttpError returns clear actionable diagnostics', () => {
  assert.match(
    formatResendHttpError(401, { message: 'API key is invalid' }, 'err'),
    /RESEND_API_KEY/
  );
  assert.match(
    formatResendHttpError(
      403,
      { message: 'You can only send testing emails to your own email address.' },
      'err'
    ),
    /sandbox restriction/i
  );
  assert.match(
    formatResendHttpError(
      403,
      { message: 'The dakbaksho.org domain is not verified.' },
      'err'
    ),
    /not verified/i
  );
  assert.match(
    formatResendHttpError(429, { name: 'daily_quota_exceeded' }, 'err'),
    /00:00 UTC/
  );
  assert.match(
    formatResendHttpError(422, { message: 'Invalid from field' }, 'err'),
    /Invalid from field/
  );
  assert.match(
    formatResendHttpError(503, null, 'err'),
    /temporarily unavailable/i
  );
});
