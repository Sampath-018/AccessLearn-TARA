import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { HttpError } from './security.mjs'
const names = {
  accessibility: 'AccessLearn_Accessibility.zip',
  performance: 'AccessLearn_Performance.zip',
  profiler: 'AccessLearn_React_Profiler.zip',
  complete: 'AccessLearn_Research.zip',
}
export function bundlePath(id) {
  if (!Object.hasOwn(names, id)) throw new HttpError(404, 'Bundle not found.')
  return fileURLToPath(new URL('../research/bundles/' + names[id], import.meta.url))
}
export async function evidenceInfo() {
  try {
    return JSON.parse(
      await readFile(new URL('../research/bundles/manifest.json', import.meta.url), 'utf8')
    )
  } catch (e) {
    if (e.code === 'ENOENT') return { bundles: [], metrics: [], runCount: 0 }
    throw e
  }
}
export async function referenceRuns(normalize) {
  const folder = new URL('../research/evidence/lighthouse/', import.meta.url)
  const { runs } = JSON.parse(await readFile(new URL('summary.json', folder), 'utf8'))
  return Promise.all(
    runs.map(async ({ id, stage, tool, page, conditions, measured_at }) => {
      if (
        !/^\d{2}-(baseline|optimized)\.json$/.test(id) ||
        tool !== 'lighthouse' ||
        !id.endsWith('-' + stage + '.json')
      )
        throw new HttpError(422, 'Check the packaged report names.')
      const report = JSON.parse(await readFile(new URL(id, folder), 'utf8'))
      return normalize({
        stage,
        tool,
        page,
        conditions,
        measured_at,
        report,
        experiment: 'AccessLearn Campus reference',
      })
    })
  )
}
