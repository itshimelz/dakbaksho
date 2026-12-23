import fs from 'node:fs/promises';
import path from 'node:path';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default async function AppleIcon() {
  const iconPath = path.join(process.cwd(), 'public', 'icons', 'apple-touch-icon.png');
  const bytes = await fs.readFile(iconPath);
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
