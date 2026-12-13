import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export async function updateGitHubSecret({ repo, token, secretName, secretValue }) {
  if (!repo || !token) {
    return { updated: false, reason: 'not_configured' };
  }

  const sodium = require('libsodium-wrappers');

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': '66rpg-flower-card-checkin',
  };

  const keyResp = await fetch(
    `https://api.github.com/repos/${repo}/actions/secrets/public-key`,
    { headers },
  );

  if (!keyResp.ok) {
    const body = await keyResp.text();
    throw new Error(`获取仓库公钥失败 (${keyResp.status}): ${body.slice(0, 200)}`);
  }

  const { key, key_id: keyId } = await keyResp.json();

  await sodium.ready;
  const binKey = sodium.from_base64(key, sodium.base64_variants.ORIGINAL);
  const binSec = sodium.from_string(secretValue);
  const encBytes = sodium.crypto_box_seal(binSec, binKey);
  const encryptedValue = sodium.to_base64(encBytes, sodium.base64_variants.ORIGINAL);

  const putResp = await fetch(
    `https://api.github.com/repos/${repo}/actions/secrets/${encodeURIComponent(secretName)}`,
    {
      method: 'PUT',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        encrypted_value: encryptedValue,
        key_id: keyId,
      }),
    },
  );

  if (!putResp.ok) {
    const body = await putResp.text();
    throw new Error(`回写 Secret ${secretName} 失败 (${putResp.status}): ${body.slice(0, 200)}`);
  }

  return { updated: true };
}
