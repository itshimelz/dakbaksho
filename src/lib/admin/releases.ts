import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type {
  AdminReleaseSnapshot,
  AndroidApkMetadata,
  AndroidGradleVersion,
  AndroidReleaseManifest,
} from './release-types';

const DEFAULT_MANIFEST: AndroidReleaseManifest = {
  latestVersionCode: 1,
  latestVersionName: '0.0.1',
  minSupportedVersionCode: 1,
  downloadUrl: 'https://dakbaksho.org/downloads/dakbaksho.apk',
  releaseNotes: 'Initial release with native WebView, push notifications, and built-in auto-updates.',
};

function parseManifest(raw: Partial<AndroidReleaseManifest>): AndroidReleaseManifest {
  return {
    latestVersionCode:
      typeof raw.latestVersionCode === 'number' && raw.latestVersionCode > 0
        ? Math.floor(raw.latestVersionCode)
        : DEFAULT_MANIFEST.latestVersionCode,
    latestVersionName:
      typeof raw.latestVersionName === 'string' && raw.latestVersionName.trim()
        ? raw.latestVersionName.trim()
        : DEFAULT_MANIFEST.latestVersionName,
    minSupportedVersionCode:
      typeof raw.minSupportedVersionCode === 'number' && raw.minSupportedVersionCode > 0
        ? Math.floor(raw.minSupportedVersionCode)
        : DEFAULT_MANIFEST.minSupportedVersionCode,
    downloadUrl:
      typeof raw.downloadUrl === 'string' && raw.downloadUrl.startsWith('https://')
        ? raw.downloadUrl.trim()
        : DEFAULT_MANIFEST.downloadUrl,
    releaseNotes:
      typeof raw.releaseNotes === 'string' && raw.releaseNotes.trim()
        ? raw.releaseNotes.trim()
        : DEFAULT_MANIFEST.releaseNotes,
  };
}

function isTrustedDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return parsed.protocol === 'https:' && (host === 'dakbaksho.org' || host === 'www.dakbaksho.org');
  } catch {
    return false;
  }
}

async function readGradleVersion(root: string): Promise<AndroidGradleVersion | null> {
  try {
    const gradlePath = path.join(root, 'android', 'app', 'build.gradle.kts');
    const source = await readFile(gradlePath, 'utf8');
    const codeMatch = source.match(/versionCode\s*=\s*(\d+)/);
    const nameMatch = source.match(/versionName\s*=\s*"([^"]+)"/);
    if (!codeMatch || !nameMatch) return null;
    const versionCode = Number(codeMatch[1]);
    const versionName = nameMatch[1].trim();
    if (!Number.isFinite(versionCode) || versionCode <= 0 || !versionName) return null;
    return { versionCode, versionName };
  } catch {
    return null;
  }
}

async function readApkMetadata(root: string): Promise<AndroidApkMetadata> {
  const relPath = 'public/downloads/dakbaksho.apk';
  const absPath = path.join(root, 'public', 'downloads', 'dakbaksho.apk');
  try {
    const [info, buffer] = await Promise.all([stat(absPath), readFile(absPath)]);
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    return {
      exists: true,
      path: relPath,
      sizeBytes: info.size,
      modifiedAt: info.mtime.toISOString(),
      sha256,
    };
  } catch {
    return {
      exists: false,
      path: relPath,
      sizeBytes: 0,
      modifiedAt: null,
      sha256: null,
    };
  }
}

export async function getAdminReleaseSnapshot(): Promise<AdminReleaseSnapshot> {
  const root = process.cwd();
  const checkedAt = new Date().toISOString();
  const manifestRelPath = 'public/downloads/android-release.json';
  const manifestAbsPath = path.join(root, 'public', 'downloads', 'android-release.json');

  let manifestFound = false;
  let manifestModifiedAt: string | null = null;
  let fileManifest: AndroidReleaseManifest = { ...DEFAULT_MANIFEST };

  try {
    const [raw, info] = await Promise.all([
      readFile(manifestAbsPath, 'utf8'),
      stat(manifestAbsPath),
    ]);
    const parsed = JSON.parse(raw) as Partial<AndroidReleaseManifest>;
    fileManifest = parseManifest(parsed);
    manifestFound = true;
    manifestModifiedAt = info.mtime.toISOString();
  } catch {}

  const envOverridesActive: string[] = [];
  const envVersionCode = Number(process.env.ANDROID_LATEST_VERSION_CODE);
  const envMinCode = Number(process.env.ANDROID_MIN_SUPPORTED_VERSION_CODE);
  const envVersionName = process.env.ANDROID_LATEST_VERSION_NAME?.trim();
  const envDownloadUrl = process.env.ANDROID_APK_URL?.trim();
  const envReleaseNotes = process.env.ANDROID_RELEASE_NOTES?.trim();

  if (Number.isFinite(envVersionCode) && envVersionCode > 0) {
    envOverridesActive.push('ANDROID_LATEST_VERSION_CODE');
  }
  if (Number.isFinite(envMinCode) && envMinCode > 0) {
    envOverridesActive.push('ANDROID_MIN_SUPPORTED_VERSION_CODE');
  }
  if (envVersionName) {
    envOverridesActive.push('ANDROID_LATEST_VERSION_NAME');
  }
  if (envDownloadUrl && envDownloadUrl.startsWith('https://')) {
    envOverridesActive.push('ANDROID_APK_URL');
  }
  if (envReleaseNotes) {
    envOverridesActive.push('ANDROID_RELEASE_NOTES');
  }

  const effectiveManifest: AndroidReleaseManifest = {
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
  };

  const [apk, gradleVersion] = await Promise.all([
    readApkMetadata(root),
    readGradleVersion(root),
  ]);

  const warnings: string[] = [];
  if (!manifestFound) {
    warnings.push('Static manifest public/downloads/android-release.json was not found; falling back to defaults.');
  }
  if (!apk.exists) {
    warnings.push('Release APK public/downloads/dakbaksho.apk is missing.');
  }
  if (effectiveManifest.minSupportedVersionCode > effectiveManifest.latestVersionCode) {
    warnings.push(
      `minSupportedVersionCode (${effectiveManifest.minSupportedVersionCode}) is higher than latestVersionCode (${effectiveManifest.latestVersionCode}).`
    );
  }
  if (!isTrustedDownloadUrl(effectiveManifest.downloadUrl)) {
    warnings.push(
      'downloadUrl is not on https://dakbaksho.org; Android AppUpdater will reject untrusted update URLs.'
    );
  }
  if (
    gradleVersion &&
    (gradleVersion.versionCode !== fileManifest.latestVersionCode ||
      gradleVersion.versionName !== fileManifest.latestVersionName)
  ) {
    warnings.push(
      `Gradle (${gradleVersion.versionName} / code ${gradleVersion.versionCode}) differs from android-release.json (${fileManifest.latestVersionName} / code ${fileManifest.latestVersionCode}).`
    );
  }
  if (envOverridesActive.length > 0) {
    warnings.push(
      `Environment override(s) active for /api/app/version: ${envOverridesActive.join(', ')}.`
    );
  }
  if (
    apk.exists &&
    apk.modifiedAt &&
    manifestModifiedAt &&
    new Date(apk.modifiedAt).getTime() - new Date(manifestModifiedAt).getTime() > 60_000
  ) {
    warnings.push(
      'APK file is newer than android-release.json. Bump the version manifest if shipping a new build to auto-prompt installed apps.'
    );
  }

  return {
    checkedAt,
    manifestPath: manifestRelPath,
    manifestFound,
    manifestModifiedAt,
    fileManifest,
    effectiveManifest,
    envOverridesActive,
    apk,
    gradleVersion,
    warnings,
  };
}
