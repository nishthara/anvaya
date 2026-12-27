import { startRecording } from './microphone'
import type { Recording } from './microphone'

/** A microphone that also says how loud it is, for whoever needs to know when somebody has stopped talking. */
export interface Ear {
  record: () => Promise<() => Promise<Recording>>
  /** From 0 to 1. Loud when this phone can't say, so that nobody is cut off. */
  loudness: () => number
}

export function createEar(): Ear {
  let hearing: { context: AudioContext; meter: AnalyserNode; samples: Float32Array<ArrayBuffer> } | null = null

  function measure(stream: MediaStream): void {
    try {
      const context = new AudioContext()
      const meter = context.createAnalyser()
      context.createMediaStreamSource(stream).connect(meter)
      hearing = { context, meter, samples: new Float32Array(meter.fftSize) }
    } catch {
      hearing = null
    }
  }

  return {
    async record() {
      const finish = await startRecording(measure)
      const mine = hearing
      return () => {
        void mine?.context.close()
        return finish()
      }
    },
    loudness() {
      if (hearing?.context.state !== 'running') return 1
      hearing.meter.getFloatTimeDomainData(hearing.samples)
      return hearing.samples.reduce((most, one) => Math.max(most, Math.abs(one)), 0)
    },
  }
}
