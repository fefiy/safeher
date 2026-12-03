import { useCallback, useEffect, useRef, useState } from 'react';
import Sound from 'react-native-nitro-sound';
import type { Language } from '../api/contract';
import { api, errorCode, type ApiErrorCode } from '../api/client';
import { ensureMicrophone } from '../sos/permissions';
import { deleteLocalFile } from './files';

export type VoiceState = 'idle' | 'recording' | 'transcribing';

/**
 * Record → stop → POST /api/stt → text. The recording is deleted from the phone
 * right after it is sent, whether transcription worked or not.
 */
export function useVoiceNote(language: Language) {
  const [state, setState] = useState<VoiceState>('idle');
  const [error, setError] = useState<ApiErrorCode | 'mic_denied' | null>(null);
  const recording = useRef(false);

  useEffect(
    () => () => {
      if (recording.current) {
        Sound.stopRecorder()
          .then(deleteLocalFile)
          .catch(() => {});
      }
    },
    [],
  );

  const start = useCallback(async () => {
    setError(null);
    if (!(await ensureMicrophone())) {
      setError('mic_denied');
      return;
    }
    try {
      await Sound.startRecorder();
      recording.current = true;
      setState('recording');
    } catch {
      setError('server');
    }
  }, []);

  /** Stops recording and resolves with the transcript (null on failure). */
  const stop = useCallback(async (): Promise<string | null> => {
    if (!recording.current) {
      return null;
    }
    recording.current = false;
    setState('transcribing');
    let uri: string | null = null;
    try {
      uri = await Sound.stopRecorder();
      const res = await api.speechToText(
        { uri, name: 'voice-note.m4a', type: 'audio/mp4' },
        language,
      );
      return res.text;
    } catch (err) {
      setError(errorCode(err));
      return null;
    } finally {
      await deleteLocalFile(uri);
      setState('idle');
    }
  }, [language]);

  return { state, error, start, stop };
}
