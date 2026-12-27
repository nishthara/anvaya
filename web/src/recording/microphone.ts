import type { AudioContentType } from '@anvaya/shared'

/** Best first. Android browsers record WebM, and iPhones record MP4. */
const FORMATS: readonly AudioContentType[] = ['audio/webm', 'audio/mp4', 'audio/ogg']

export interface Recording {
  audio: Blob
  contentType: AudioContentType
}

/** Asks for the microphone and starts. Call the returned function to stop. Throws if it is not allowed. `opened` gets what it hears. */
export async function startRecording(opened?: (stream: MediaStream) => void): Promise<() => Promise<Recording>> {
  const contentType = FORMATS.find((format) => MediaRecorder.isTypeSupported(format))
  if (!contentType) throw new Error('This browser records in no format we know')

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const close = () => {
    for (const track of stream.getTracks()) track.stop()
  }
  const pieces: Blob[] = []
  const recorder = begin()
  opened?.(stream)

  function begin(): MediaRecorder {
    try {
      const started = new MediaRecorder(stream, { mimeType: contentType })
      started.ondataavailable = ({ data }) => pieces.push(data)
      started.start()
      return started
    } catch (error) {
      close()
      throw error
    }
  }

  return () =>
    new Promise((resolve) => {
      const done = () => {
        close()
        resolve({ audio: new Blob(pieces, { type: contentType }), contentType })
      }
      recorder.onstop = done
      // When it ended by itself, `onstop` never comes any more.
      if (recorder.state === 'inactive') done()
      else recorder.stop()
    })
}
