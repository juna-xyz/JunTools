/**
 * Shared ONNX Runtime Web guards for the Doc Scanner and JunSR engines: refuse software
 * WebGPU adapters (SwiftShader/llvmpipe/WARP — slower than WASM and prone to hanging on
 * low-end phones & headless browsers) and bound GPU calls with timeouts so a stuck adapter
 * falls back to WASM instead of freezing the tool. Never imports `onnxruntime-web` itself.
 */
interface WebGpuAdapterLike {
  isFallbackAdapter?: boolean
  info?: {
    isFallbackAdapter?: boolean
    vendor?: string
    architecture?: string
    description?: string
    device?: string
  }
}

type NavigatorWithGpu = Navigator & {
  gpu?: { requestAdapter?: (opts?: { powerPreference?: string }) => Promise<unknown> }
}

export function isSoftwareWebGpuAdapter(adapter: unknown): boolean {
  if (!adapter || typeof adapter !== 'object') return true
  const a = adapter as WebGpuAdapterLike
  if (a.isFallbackAdapter === true || a.info?.isFallbackAdapter === true) {
    return true
  }
  const desc = [a.info?.vendor, a.info?.architecture, a.info?.description, a.info?.device]
    .filter(Boolean)
    .join(' ')
  return /swiftshader|llvmpipe|softpipe|lavapipe|basic render|warp|cpu/i.test(desc)
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(label))
    }, ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

export function canRequestWebGpu(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof (navigator as NavigatorWithGpu).gpu?.requestAdapter === 'function'
  )
}

/** True only for a real (hardware) WebGPU adapter that answers within `timeoutMs`. */
export async function hasHardwareWebGpuAdapter(timeoutMs = 4000): Promise<boolean> {
  if (!canRequestWebGpu()) return false
  try {
    const adapter = await withTimeout(
      (navigator as NavigatorWithGpu).gpu!.requestAdapter!({ powerPreference: 'high-performance' }),
      timeoutMs,
      'WebGPU adapter request timeout',
    )
    return Boolean(adapter) && !isSoftwareWebGpuAdapter(adapter)
  } catch {
    return false
  }
}
