import test from 'node:test';
import assert from 'node:assert/strict';
import { maskEmail, formatAuthError, validateAuthCredentials } from './AuthScreen';

test('Auth UX Suite: Signup Email Verification & Rate Limit Feedback', async (t) => {
  await t.test('1. maskEmail obscures sensitive email local part while retaining domain context', () => {
    // Standard email
    const masked1 = maskEmail('priya.sharma@family.org');
    assert.ok(!masked1.includes('priya.sharma'), 'Must not reveal full local part');
    assert.ok(masked1.startsWith('pr'), 'Should show initial 2 chars');
    assert.ok(masked1.endsWith('a@family.org'), 'Should show trailing char and domain');
    assert.ok(masked1.includes('*'), 'Must include masking asterisks');

    // Corporate / healthcare email
    const masked2 = maskEmail('caregiver@sharmahealth.org');
    assert.ok(!masked2.includes('caregiver'));
    assert.ok(masked2.endsWith('@sharmahealth.org'));

    // Short local part (3 chars)
    const masked3 = maskEmail('dan@domain.com');
    assert.ok(masked3.startsWith('da'));
    assert.ok(masked3.endsWith('n@domain.com'));

    // 2-char local part
    const masked4 = maskEmail('jo@domain.com');
    assert.equal(masked4, 'j*@domain.com');

    // Edge case: single char or empty
    assert.equal(maskEmail('a@domain.com'), 'a@domain.com');
    assert.equal(maskEmail('invalid-email'), 'invalid-email');
  });

  await t.test('2. formatAuthError provides friendly guidance for Supabase email rate limits', () => {
    const rateLimitError = 'Email rate limit exceeded';
    const friendly = formatAuthError(rateLimitError);
    assert.ok(
      friendly.includes('Supabase email delivery rate limit reached'),
      'Must explain rate limit clearly'
    );
    assert.ok(
      friendly.includes('check your inbox'),
      'Must guide user to check their email for already-sent link'
    );
    assert.ok(
      friendly.includes('wait a few minutes'),
      'Must advise waiting instead of repeatedly retrying'
    );

    // Over email send rate limit variant
    const codeVariant = 'over_email_send_rate_limit';
    assert.ok(formatAuthError(codeVariant).includes('Supabase email delivery rate limit reached'));
  });

  await t.test('3. formatAuthError guides existing registered users to Sign In', () => {
    const duplicateError = 'User already registered';
    const guidance = formatAuthError(duplicateError);
    assert.ok(
      guidance.includes('already exists'),
      'Must inform that account exists'
    );
    assert.ok(
      guidance.includes('switch to Sign In'),
      'Must advise switching to Sign In tab'
    );
  });

  await t.test('4. formatAuthError preserves standard validation and system errors safely', () => {
    const passwordError = 'Password should be at least 6 characters.';
    assert.equal(formatAuthError(passwordError), passwordError);

    const credentialError = 'Invalid login credentials';
    assert.equal(formatAuthError(credentialError), credentialError);
  });

  await t.test('5. validateAuthCredentials enforces password length and confirmation match', () => {
    // Missing fields
    assert.equal(
      validateAuthCredentials(false, '', 'secret123'),
      'Please provide both email and password.'
    );
    assert.equal(
      validateAuthCredentials(false, 'test@family.org', ''),
      'Please provide both email and password.'
    );

    // Invalid email
    assert.equal(
      validateAuthCredentials(false, 'invalid-email-no-at', 'secret123'),
      'Please enter a valid email address.'
    );

    // Password too short (< 6 chars)
    assert.equal(
      validateAuthCredentials(false, 'test@family.org', '12345'),
      'Password must be at least 6 characters.'
    );

    // Valid sign in
    assert.equal(
      validateAuthCredentials(false, 'test@family.org', 'securePass123'),
      null
    );

    // Registration password mismatch
    assert.equal(
      validateAuthCredentials(true, 'test@family.org', 'securePass123', 'wrongPass456'),
      'Passwords do not match. Please verify both password fields.'
    );

    // Registration password match
    assert.equal(
      validateAuthCredentials(true, 'test@family.org', 'securePass123', 'securePass123'),
      null
    );
  });
});
