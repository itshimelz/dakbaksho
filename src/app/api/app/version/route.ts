import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { CACHE_CONTROL, withCacheControl } from '@/lib/security/http';

export const dynamic = 'force-dynamic';

interface AndroidReleaseManifest {
  latestVersionCode: number;
  latestVersionName: string;
  minSupportedVersionCode: number;
  downloadUrl: string;
  releaseNotes: string;
  sha256?: string;
}

const DEFAULT_MANIFEST: AndroidReleaseManifest = {
  latestVersionCode: 1,
  latestVersionName: '0.0.1',
  minSupportedVersionCode: 1,
  downloadUrl: 'https://dakbaksho.org/downloads/dakbaksho.apk',
  releaseNotes: 'Initial release with native WebView, push notifications, and built-in auto-updates.',
};

async function readStaticManifest(): Promise<AndroidReleaseManifest> {
  try {
    const filePath = path.join(process.cwd(), 'public', 'downloads', 'android-release.json');
    const raw = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AndroidReleaseManifest>;
    return {
      latestVersionCode:
        typeof parsed.latestVersionCode === 'number' && parsed.latestVersionCode > 0
          ? Math.floor(parsed.latestVersionCode)
          : DEFAULT_MANIFEST.latestVersionCode,
      latestVersionName:
        typeof parsed.latestVersionName === 'string' && parsed.latestVersionName.trim()
          ? parsed.latestVersionName.trim()
          : DEFAULT_MANIFEST.latestVersionName,
      minSupportedVersionCode:
        typeof parsed.minSupportedVersionCode === 'number' && parsed.minSupportedVersionCode > 0
          ? Math.floor(parsed.minSupportedVersionCode)
          : DEFAULT_MANIFEST.minSupportedVersionCode,
      downloadUrl:
        typeof parsed.downloadUrl === 'string' && parsed.downloadUrl.startsWith('https://')
          ? parsed.downloadUrl.trim()
          : DEFAULT_MANIFEST.downloadUrl,
      releaseNotes:
        typeof parsed.releaseNotes === 'string' && parsed.releaseNotes.trim()
          ? parsed.releaseNotes.trim()
          : DEFAULT_MANIFEST.releaseNotes,
      sha256:
        typeof parsed.sha256 === 'string' && /^[a-fA-F0-9]{64}$/.test(parsed.sha256.trim())
          ? parsed.sha256.trim().toLowerCase()
          : undefined,
    };
  } catch {
    return DEFAULT_MANIFEST;
  }
}

async function handleGet() {
  const fileManifest = await readStaticManifest();

  const envVersionCode = Number(process.env.ANDROID_LATEST_VERSION_CODE);
  const envMinCode = Number(process.env.ANDROID_MIN_SUPPORTED_VERSION_CODE);
  const envVersionName = process.env.ANDROID_LATEST_VERSION_NAME?.trim();
  const envDownloadUrl = process.env.ANDROID_APK_URL?.trim();
  const envReleaseNotes = process.env.ANDROID_RELEASE_NOTES?.trim();
  const envSha256 = process.env.ANDROID_APK_SHA256?.trim().toLowerCase();

  const payload: AndroidReleaseManifest = {
    latestVersionCode:
      Number.isFinite(envVersionCode) && envVersionCode > 0
        ? Math.floor(envVersionCode)
        : fileManifest.latestVersionCode,
    latestVersionName: envVersionName || fileManifest.latestVersionName,
    minSupportedVersionCode:
      Number.isFinite(envMinCode) && envMinCode > 0
        ? Math.floor(envMinCode)
        : fileManifest.minSupportedVersionCode,
    downloadUrl:
      envDownloadUrl && envDownloadUrl.startsWith('https://')
        ? envDownloadUrl
        : fileManifest.downloadUrl,
    releaseNotes: envReleaseNotes || fileManifest.releaseNotes,
    ...(envSha256 && /^[a-f0-9]{64}$/.test(envSha256)
      ? { sha256: envSha256 }
      : fileManifest.sha256
        ? { sha256: fileManifest.sha256 }
        : {}),
  };

  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': CACHE_CONTROL.publicShort,
    },
  });
}

export async function GET() {
  return withCacheControl(await handleGet(), CACHE_CONTROL.publicShort);
}
