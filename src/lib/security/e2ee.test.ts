import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearCachedVaultPrivateKey,
  decryptLetterPayload,
  decryptLetterWithSecretLink,
  encryptLetterForPair,
  encryptLetterWithSecretLink,
  exportPublicKeyJwk,
  generateIdentityKeyPair,
  getCachedVaultPrivateKey,
  setCachedVaultPrivateKey,
  unwrapPrivateKeyWithPassphrase,
  wrapPrivateKeyWithPassphrase,
} from './e2ee';

test('identity keypair generation, JWK export, and passphrase wrap/unwrap round-trip', async () => {
  const pair = await generateIdentityKeyPair();
  const jwk = await exportPublicKeyJwk(pair.publicKey);
  assert.equal(jwk.kty, 'RSA');
  assert.ok(jwk.n && jwk.e);

  await assert.rejects(
    () => wrapPrivateKeyWithPassphrase(pair.privateKey, 'short'),
    /at least 10 characters/
  );

  const backup = await wrapPrivateKeyWithPassphrase(pair.privateKey, 'vintage-postal-vault-1886');
  assert.equal(backup.keyVersion, 1);
  assert.ok(backup.encryptedPrivateKey.length > 0);
  assert.ok(backup.privateKeySalt.length > 0);
  assert.ok(backup.privateKeyIv.length > 0);

  const unwrapped = await unwrapPrivateKeyWithPassphrase(backup, 'vintage-postal-vault-1886');
  assert.equal(unwrapped.type, 'private');

  await assert.rejects(() =>
    unwrapPrivateKeyWithPassphrase(backup, 'wrong-vault-passphrase-999')
  );
});

test('encryptLetterForPair decrypts for recipient and sender and rejects unrelated key', async () => {
  const sender = await generateIdentityKeyPair();
  const recipient = await generateIdentityKeyPair();
  const outsider = await generateIdentityKeyPair();

  const senderJwk = await exportPublicKeyJwk(sender.publicKey);
  const recipientJwk = await exportPublicKeyJwk(recipient.publicKey);

  const sample = {
    salutation: 'My Dear Friend,',
    body: 'This letter travels under seal from Dhaka to Bogura — চিঠি নিরাপদ।',
    closing: 'Yours faithfully,',
  };

  const envelope = await encryptLetterForPair(sample, recipientJwk, senderJwk);
  assert.equal(envelope.encryptionVersion, 1);
  assert.ok(envelope.encryptedPayload.length > 0);
  assert.ok(envelope.payloadIv.length > 0);
  assert.ok(envelope.recipientWrappedKey.length > 0);
  assert.ok(envelope.senderWrappedKey && envelope.senderWrappedKey.length > 0);

  const recipientCopy = await decryptLetterPayload(
    {
      encryptedPayload: envelope.encryptedPayload,
      payloadIv: envelope.payloadIv,
      wrappedKey: envelope.recipientWrappedKey,
    },
    recipient.privateKey
  );
  assert.deepEqual(recipientCopy, sample);

  const senderCopy = await decryptLetterPayload(
    {
      encryptedPayload: envelope.encryptedPayload,
      payloadIv: envelope.payloadIv,
      wrappedKey: envelope.senderWrappedKey!,
    },
    sender.privateKey
  );
  assert.deepEqual(senderCopy, sample);

  await assert.rejects(() =>
    decryptLetterPayload(
      {
        encryptedPayload: envelope.encryptedPayload,
        payloadIv: envelope.payloadIv,
        wrappedKey: envelope.recipientWrappedKey,
      },
      outsider.privateKey
    )
  );
});

test('secret-link encryption round-trip and vault session cache lifecycle', async () => {
  const sample = {
    salutation: 'Greetings,',
    body: 'A private dispatch unlocked solely by the link fragment.',
    closing: 'Ever yours,',
  };

  const sealed = await encryptLetterWithSecretLink(sample);
  const opened = await decryptLetterWithSecretLink(
    sealed.encryptedPayload,
    sealed.payloadIv,
    sealed.secretKeyFragment
  );
  assert.deepEqual(opened, sample);

  assert.equal(getCachedVaultPrivateKey(), null);
  const pair = await generateIdentityKeyPair();
  setCachedVaultPrivateKey(pair.privateKey);
  assert.equal(getCachedVaultPrivateKey(), pair.privateKey);
  clearCachedVaultPrivateKey();
  assert.equal(getCachedVaultPrivateKey(), null);
});
