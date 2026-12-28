export interface AndroidReleaseManifest {
  latestVersionCode: number;
  latestVersionName: string;
  minSupportedVersionCode: number;
  downloadUrl: string;
  releaseNotes: string;
}

export interface AndroidApkMetadata {
  exists: boolean;
  path: string;
  sizeBytes: number;
  modifiedAt: string | null;
  sha256: string | null;
}

export interface AndroidGradleVersion {
  versionCode: number;
  versionName: string;
}

export interface AdminReleaseSnapshot {
  checkedAt: string;
  manifestPath: string;
  manifestFound: boolean;
  manifestModifiedAt: string | null;
  fileManifest: AndroidReleaseManifest;
  effectiveManifest: AndroidReleaseManifest;
  envOverridesActive: string[];
  apk: AndroidApkMetadata;
  gradleVersion: AndroidGradleVersion | null;
  warnings: string[];
}

export type ClientUpdateOutcome = 'UP_TO_DATE' | 'OPTIONAL_UPDATE' | 'MANDATORY_UPDATE';

export function evaluateClientUpdateOutcome(
  clientVersionCode: number,
  manifest: Pick<AndroidReleaseManifest, 'latestVersionCode' | 'minSupportedVersionCode'>
): ClientUpdateOutcome {
  if (clientVersionCode < manifest.minSupportedVersionCode) {
    return 'MANDATORY_UPDATE';
  }
  if (clientVersionCode < manifest.latestVersionCode) {
    return 'OPTIONAL_UPDATE';
  }
  return 'UP_TO_DATE';
}
