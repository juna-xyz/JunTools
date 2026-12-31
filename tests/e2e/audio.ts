import type { Page } from '@playwright/test'

const MPEG1_LAYER3_KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const MPEG1_HZ = [44_100, 48_000, 32_000]

/** Walks through the frames of an MP3, so a wrong bit rate, a cut or broken file cannot pass. */
export function readMp3(file: Buffer): { kbps: number[]; seconds: number } {
  let at = 0
  if (file.toString('latin1', 0, 3) === 'ID3') {
    at = 10 + ((file[6] << 21) | (file[7] << 14) | (file[8] << 7) | file[9])
  }
  const rates = new Set<number>()
  let seconds = 0
  while (at + 4 <= file.length) {
    const kbps = MPEG1_LAYER3_KBPS[file[at + 2] >> 4]
    const hz = MPEG1_HZ[(file[at + 2] >> 2) & 3]
    if (file[at] !== 0xff || (file[at + 1] & 0xfe) !== 0xfa || !kbps || !hz) throw new Error(`No MP3 frame at byte ${at}`)
    rates.add(kbps)
    seconds += 1152 / hz
    at += Math.floor((144_000 * kbps) / hz) + ((file[at + 2] >> 1) & 1)
  }
  return { kbps: [...rates], seconds }
}

/** The pitch in Hz at the given second, heard by the browser's own decoder. */
export async function pitchAt(page: Page, file: Buffer, second: number): Promise<number> {
  return page.evaluate(
    async ({ base64, second }) => {
      const bytes = Uint8Array.fromBase64(base64)
      const audio = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(bytes.buffer)
      const samples = audio.getChannelData(0).subarray(second * 48_000, (second + 0.5) * 48_000)
      let crossings = 0
      for (let i = 1; i < samples.length; i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings += 1
      return crossings * 2
    },
    { base64: file.toString('base64'), second },
  )
}
