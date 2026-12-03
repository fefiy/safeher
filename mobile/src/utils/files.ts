import { NativeModules } from 'react-native';

/**
 * Deletes a temporary file inside SafeHer's own storage (SafeFilesModule in
 * QuickExitModule.kt). Content URIs and paths outside the app are ignored.
 */
export async function deleteLocalFile(uri: string | null | undefined): Promise<void> {
  const native: { deleteFile?: (p: string) => Promise<boolean> } | undefined =
    NativeModules.SafeFiles;
  if (!uri || !native?.deleteFile || !uri.startsWith('file://')) {
    return;
  }
  try {
    await native.deleteFile(uri);
  } catch {
    // Best effort: never block the user on cleanup.
  }
}
