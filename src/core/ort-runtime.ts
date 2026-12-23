import { tr } from './locale'
import ortLoaderUrl from 'onnxruntime-web/ort-wasm-simd-threaded.jsep.mjs?url'
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.jsep.wasm?url'

export type OrtModule = typeof import('onnxruntime-web')

let ortModule: Promise<OrtModule> | null = null

export function detectWasmThreadCount(): number {
  if (globalThis.crossOriginIsolated !== true || typeof SharedArrayBuffer === 'undefined') return 1
  return Math.min(4, Math.max(1, navigator.hardwareConcurrency || 2))
}

/**
 * Loads ONNX Runtime Web once for both the Doc Scanner and JunSR engines. The WASM pair is
 * imported as hashed assets: a package upgrade gets new URLs, so a returning visitor can never
 * run the new runtime against an old cached binary.
 */
export function loadOrt(): Promise<OrtModule> {
  ortModule ??= import('onnxruntime-web').then(
    (ort) => {
      ort.env.wasm.wasmPaths = { mjs: ortLoaderUrl, wasm: ortWasmUrl }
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
