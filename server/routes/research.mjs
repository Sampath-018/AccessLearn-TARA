import { zipSync, strToU8 } from 'fflate'
import { bundlePath, evidenceInfo, referenceRuns } from '../bundles.mjs'
import { Router } from 'express'
import { randomUUID, createHash } from 'node:crypto'
import { z } from 'zod'
import { requireAdmin, requireUser, requireEdition, HttpError, recordActivity } from '../security.mjs'
import { metricInfo, compareRuns, runsCsv } from '../../shared/research.mjs'
const runSchema = z
  .object({
    tool: z.enum(['lighthouse', 'axe', 'manual', 'webpagetest', 'profiler', 'battery']),
    stage: z.enum(['baseline', 'optimized']),
    experiment: z.string().trim().min(3).max(100),
    page: z
      .string()
      .regex(/^\/[^?#]*$/, 'Use a pathname without query strings or fragments.')
      .max(200),
    conditions: z.string().trim().min(10).max(2000),
    measured_at: z.string().datetime(),
    metrics: z.record(z.string(), z.number().finite().nonnegative()).default({}),
    details: z.record(z.unknown()).default({}),
    report: z.unknown().optional(),
  })
  .strict()
export function normalizeRun(body) {
  const data = runSchema.parse(body)
  if (data.tool === 'lighthouse') {
    const report = data.report
    if (!report?.lighthouseVersion || !report?.audits || !report?.categories)
      throw new HttpError(400, 'Choose a Lighthouse JSON report.')
    const metrics = {}
    for (const [cat, name] of [
      ['performance', 'performance_score'],
      ['accessibility', 'accessibility_score'],
    ]) {
      const value = report.categories[cat]?.score
      if (typeof value === 'number') metrics[name] = Math.round(value * 100)
    }
    for (const [audit, name] of [
      ['largest-contentful-paint', 'lcp_ms'],
      ['first-contentful-paint', 'fcp_ms'],
      ['total-blocking-time', 'tbt_ms'],
      ['cumulative-layout-shift', 'cls'],
      ['total-byte-weight', 'transfer_bytes'],
      ['bootup-time', 'script_ms'],
    ]) {
      const value = report.audits[audit]?.numericValue
      if (typeof value === 'number' && Number.isFinite(value)) metrics[name] = value
    }
    let path
    try {
      path = new URL(report.finalDisplayedUrl || report.finalUrl || report.requestedUrl).pathname
    } catch {
      throw new HttpError(400, 'Lighthouse report URL is missing.')
    }
    if (path !== data.page)
      throw new HttpError(400, 'The page field must match the Lighthouse report pathname: ' + path)
    if (report.runtimeError)
      throw new HttpError(400, 'This Lighthouse run contains a runtime error. Rerun the audit.')
    data.metrics = metrics
    data.measured_at = z.string().datetime().parse(report.fetchTime)
    data.details = {
      lighthouseVersion: report.lighthouseVersion,
      configSettings: report.configSettings || {},
      environment: report.environment || {},
      runWarnings: report.runWarnings || [],
      audits: report.audits,
      categories: report.categories,
    }
  }
  if (data.tool === 'manual') {
    const checks = z
      .array(
        z.object({
          criterion: z.string().min(1).max(200),
          status: z.enum(['pass', 'fail', 'untested']),
          notes: z.string().max(2000),
        })
      )
      .min(1)
      .max(100)
      .parse(data.details.checks)
    data.details = { checks }
    data.metrics = {
      manual_pass: checks.filter((x) => x.status === 'pass').length,
      manual_fail: checks.filter((x) => x.status === 'fail').length,
      manual_untested: checks.filter((x) => x.status === 'untested').length,
    }
  }
  const allowed = {
    lighthouse: [
      'performance_score',
      'accessibility_score',
      'lcp_ms',
      'fcp_ms',
      'tbt_ms',
      'cls',
      'transfer_bytes',
      'script_ms',
    ],
    axe: ['violations', 'incomplete'],
    manual: ['manual_pass', 'manual_fail', 'manual_untested'],
    webpagetest: ['lcp_ms', 'fcp_ms', 'tbt_ms', 'cls', 'transfer_bytes', 'script_ms'],
    profiler: ['total_render_ms', 'commit_count'],
    battery: ['energy_mwh', 'battery_drop_percent'],
  }[data.tool]
  for (const [key, value] of Object.entries(data.metrics)) {
    if (!allowed.includes(key) || !metricInfo[key] || !Number.isFinite(value) || value < 0)
      throw new HttpError(400, 'Invalid metric: ' + key)
    if (key.endsWith('_score') && value > 100)
      throw new HttpError(400, 'Scores must be between 0 and 100.')
  }
  if (!Object.keys(data.metrics).length)
    throw new HttpError(400, 'This run has no supported measurements.')
  if (data.tool === 'battery' && !data.details.measurement_method)
    throw new HttpError(400, 'Describe the direct battery measurement method.')
  delete data.report
  return data
}
export function researchRouter(db, config) {
  const r = Router()
  r.use(requireEdition(7))
  r.post('/telemetry', requireUser, async (req, res) => {
    const data = z
      .object({
        metric: z.enum(['LCP', 'CLS', 'INP', 'FCP', 'TTFB']),
        value: z.number().finite().nonnegative().max(10000000),
        page: z
          .string()
          .regex(/^\/[^?#]*$/)
          .max(200),
      })
      .strict()
      .parse(req.body)
    await db.query('INSERT INTO performance_samples(user_id,metric,value,page) VALUES($1,$2,$3,$4)', [
      req.user.id,
      data.metric,
      data.value,
      data.page,
    ])
    res.json({ ok: true })
  })
  r.use(requireAdmin)
  r.get('/telemetry', async (req, res) => {
    const samples = (
      await db.query(
        "SELECT metric,page,count(*)::int AS samples,percentile_cont(0.5) WITHIN GROUP(ORDER BY value) AS median,percentile_cont(0.75) WITHIN GROUP(ORDER BY value) AS p75 FROM performance_samples WHERE created_at>now()-interval '30 days' GROUP BY metric,page ORDER BY page,metric"
      )
    ).rows
    res.json({ samples })
  })
  r.get('/bundles', async (req, res) => res.json(await evidenceInfo()))
  r.get('/bundles/:id', async (req, res) => res.download(bundlePath(req.params.id)))
  async function storeRun(tx, user, data) {
    const id = randomUUID()
    const canonical = (value) =>
      Array.isArray(value)
        ? value.map(canonical)
        : value && typeof value === 'object'
          ? Object.fromEntries(
              Object.keys(value)
                .sort()
                .map((k) => [k, canonical(value[k])])
            )
          : value
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify(
          canonical({
            tool: data.tool,
            page: data.page,
            measured_at: data.measured_at,
            metrics: data.metrics,
            details: data.details,
          })
        )
      )
      .digest('hex')
    const inserted = await tx.query(
      'INSERT INTO research_runs(id,created_by,tool,stage,experiment,page,conditions,measured_at,metrics,details,fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(fingerprint) DO NOTHING RETURNING id',
      [
        id,
        user,
        data.tool,
        data.stage,
        data.experiment,
        data.page,
        data.conditions,
        data.measured_at,
        data.metrics,
        data.details,
        fingerprint,
      ]
    )
    if (!inserted.rows.length) return null
    await recordActivity(tx, config.edition, user, 'research.record', id, {
      tool: data.tool,
      stage: data.stage,
    })
    return id
  }
  r.post('/runs', async (req, res) => {
    const data = normalizeRun(req.body)
    const id = await db.transaction((tx) => storeRun(tx, req.user.id, data))
    if (!id)
      throw new HttpError(
        409,
        'This measurement was already imported. Re-importing it is not a new independent run.'
      )
    res.status(201).json({ id })
  })
  r.post('/reference', async (req, res) => {
    const runs = await referenceRuns(normalizeRun)
    let inserted = 0
    await db.transaction(async (tx) => {
      for (const data of runs) if (await storeRun(tx, req.user.id, data)) inserted++
    })
    res.json({ inserted, skipped: runs.length - inserted })
  })
  async function runs(req) {
    const { experiment } = z.object({ experiment: z.string().max(100).optional() }).parse(req.query)
    return (
      await db.query(
        'SELECT id,tool,stage,experiment,page,conditions,measured_at,metrics,details,created_at FROM research_runs' +
          (experiment ? ' WHERE experiment=$1' : '') +
          ' ORDER BY measured_at DESC LIMIT 1000',
        experiment ? [experiment] : []
      )
    ).rows
  }
  r.get('/runs', async (req, res) => res.json({ runs: await runs(req) }))
  r.get('/export', async (req, res) => {
    const data = await runs(req)
    if (req.query.format === 'zip') {
      const json = (value) => strToU8(JSON.stringify(value, null, 2))
      const zip = zipSync({
        'runs.json': json({ exported_at: new Date().toISOString(), runs: data }),
        'metrics.csv': strToU8(runsCsv(data)),
        'comparison.json': json(compareRuns(data)),
        'Read me.txt': strToU8(
          'AccessLearn recorded measurements. Includes up to 1000 recent runs matching the experiment filter. Medians are grouped by tool, experiment, page and conditions. Keep the original source reports. Review notes and URLs for personal information before sharing. Automated results alone cannot establish accessibility conformance or actual energy use.'
        ),
      })
      res.attachment('accesslearn-research.zip').type('application/zip').send(Buffer.from(zip))
      return
    }
    if (req.query.format === 'csv') {
      res.attachment('accesslearn-research.csv').type('text/csv').send(runsCsv(data))
      return
    }
    res
      .attachment('accesslearn-research.json')
      .json({
        exported_at: new Date().toISOString(),
        note: 'Up to 1000 most recent runs. Filter by experiment; raw measured values, not proof of WCAG conformance or causal energy savings.',
        runs: data,
      })
  })
  r.get('/comparison', requireEdition(8), async (req, res) =>
    res.json({ groups: compareRuns(await runs(req)) })
  )
  return r
}
