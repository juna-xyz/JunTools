import { runnerImport } from 'vite'

/**
 * Loads a module from `src/core` through Vite: the app writes its imports without file extensions,
 * which Node on its own cannot resolve.
 */
export async function loadCore<T>(fileName: string): Promise<T> {
  const { module } = await runnerImport<T>(`./src/core/${fileName}`)
  return module
}
