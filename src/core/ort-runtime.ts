import { tr } from './locale'
import { hasHardwareWebGpuAdapter } from './ort-guard'
import cpuLoaderUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'
import cpuWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import gpuLoaderUrl from 'onnxruntime-web/ort-wasm-simd-threaded.jsep.mjs?url'
import gpuWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.jsep.wasm?url'

export type OrtModule = typeof import('onnxruntime-web')

let ortModule: Promise<OrtModule> | null = null

export function detectWasmThreadCount(): number {
  if (globalThis.crossOriginIsolated !== true || typeof SharedArrayBuffer === 'undefined') return 1
  return Math.min(4, Math.max(1, navigator.hardwareConcurrency || 2))
}

/** Without a usable GPU the CPU-only build does the same work at half the download and memory. */
async function importOrt(): Promise<OrtModule> {
  const useGpu = await hasHardwareWebGpuAdapter()
  const ort = await (useGpu ? import('onnxruntime-web') : import('onnxruntime-web/wasm'))
  ort.env.wasm.wasmPaths = useGpu
    ? { mjs: gpuLoaderUrl, wasm: gpuWasmUrl }
    : { mjs: cpuLoaderUrl, wasm: cpuWasmUrl }
  return ort
}

/**
 * Loads ONNX Runtime Web once for both the Doc Scanner and JunSR engines. The WASM pair is
 * imported as hashed assets: a package upgrade gets new URLs, so a returning visitor can never
 * run the new runtime against an old cached binary.
 */
export function loadOrt(): Promise<OrtModule> {
  ortModule ??= importOrt().then(
    (ort) => {
      ort.env.wasm.proxy = false
      ort.env.wasm.numThreads = detectWasmThreadCount()
      ort.env.logLevel = 'error'
      return ort
    },
    (cause: unknown) => {
      // Offline or an interrupted download: let the next attempt try again
      ortModule = null
      throw new Error(
        tr(
          'Engine AI gagal diunduh. Periksa koneksi internet, lalu muat ulang halaman bila masih gagal.',
          'The AI engine could not be downloaded. Check your internet connection, and reload the page if it keeps failing.',
        ),
        { cause },
      )
    },
  )
  return ortModule
}
