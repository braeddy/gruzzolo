// Blocco con Face ID / Touch ID tramite passkey (WebAuthn), senza server.
// È un lucchetto sull'app, non una cifratura dei dati: tiene lontani i curiosi se lasci il telefono sbloccato.

function random(n: number) {
  return crypto.getRandomValues(new Uint8Array(n))
}

function toB64(buf: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
}

function fromB64(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
}

export async function lockSupported() {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

export async function createLock(name: string) {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: random(32),
      rp: { name: 'AuraGruzzolo', id: location.hostname },
      user: { id: random(16), name: `gruzzolo-${name || 'io'}`, displayName: name || 'AuraGruzzolo' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!cred) throw new Error('Blocco non creato')
  return toB64(cred.rawId)
}

export async function unlock(credentialId: string) {
  const res = await navigator.credentials.get({
    publicKey: {
      challenge: random(32),
      rpId: location.hostname,
      allowCredentials: [{ type: 'public-key', id: fromB64(credentialId) }],
      userVerification: 'required',
      timeout: 60_000,
    },
  })
  return !!res
}
