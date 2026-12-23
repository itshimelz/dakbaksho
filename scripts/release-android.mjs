import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [, , rawCode, rawName, ...notesParts] = process.argv;
const versionCode = Number(rawCode);
const versionName = (rawName || '').trim();
const releaseNotes = notesParts.join(' ').trim() || 'Performance and reliability improvements.';

if (!Number.isInteger(versionCode) || versionCode <= 0 || !versionName) {
  console.error('Usage: node scripts/release-android.mjs <versionCode> <versionName> [releaseNotes]');
  console.error('Example: node scripts/release-android.mjs 2 1.1.0 "Faster WebView and auto updates"');
  process.exit(1);
}

const root = process.cwd();
const gradlePath = path.join(root, 'android', 'app', 'build.gradle.kts');
const manifestPath = path.join(root, 'public', 'downloads', 'android-release.json');

const gradle = await readFile(gradlePath, 'utf8');
const updatedGradle = gradle
  .replace(/versionCode\s*=\s*\d+/, `versionCode = ${versionCode}`)
  .replace(/versionName\s*=\s*"[^"]+"/, `versionName = "${versionName}"`);

if (updatedGradle === gradle) {
  console.error('Could not update versionCode/versionName in android/app/build.gradle.kts');
  process.exit(1);
}

await writeFile(gradlePath, updatedGradle, 'utf8');

let minSupportedVersionCode = 1;
let downloadUrl = 'https://dakbaksho.org/downloads/dakbaksho.apk';
try {
  const current = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (typeof current.minSupportedVersionCode === 'number' && current.minSupportedVersionCode > 0) {
    minSupportedVersionCode = current.minSupportedVersionCode;
  }
  if (typeof current.downloadUrl === 'string' && current.downloadUrl.startsWith('https://')) {
    downloadUrl = current.downloadUrl;
  }
} catch {}

const nextManifest = {
  latestVersionCode: versionCode,
  latestVersionName: versionName,
  minSupportedVersionCode,
  downloadUrl,
  releaseNotes,
};

await writeFile(manifestPath, `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf8');

console.log(`Updated Android release to v${versionName} (versionCode=${versionCode}).`);
console.log('Next steps:');
console.log('  1. cd android && ./gradlew assembleRelease');
console.log('  2. cp android/app/build/outputs/apk/release/app-release.apk public/downloads/dakbaksho.apk');
console.log('  3. Commit and deploy — existing Android apps will auto-prompt and install the update.');
