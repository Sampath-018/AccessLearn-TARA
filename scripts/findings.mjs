import { readFile } from 'node:fs/promises'
const format = (v) => (v == null ? '—' : v.toLocaleString('en-GB', { maximumFractionDigits: 5 }))
export async function findings({ groups, axe, results, folder }) {
  const scans = await Promise.all(
    axe.map(async (name) => JSON.parse(await readFile(folder + 'browser/' + name, 'utf8')))
  )
  const issues = scans.reduce((n, s) => n + s.metrics.violations, 0)
  const review = scans.filter((s) => s.metrics.incomplete > 0).length
  const g = groups.length === 1 ? groups[0] : null
  const cell = (m, stage) =>
    '<td><strong>' +
    format(m[stage]) +
    '</strong><br><small>' +
    format(m[stage + 'Min']) +
    ' – ' +
    format(m[stage + 'Max']) +
    '</small></td>'
  const rows = g
    ? g.metrics
        .map(
          (m) =>
            '<tr><th scope="row">' +
            m.label +
            ' ' +
            (m.unit ? '(' + m.unit + ')' : '') +
            '</th>' +
            cell(m, 'baseline') +
            cell(m, 'optimized') +
            '<td>' +
            format(m.delta) +
            '</td></tr>'
        )
        .join('')
    : ''
  const transfer = g?.metrics.find((m) => m.key === 'transfer_bytes')
  const paint = g?.metrics.find((m) => m.key === 'lcp_ms')
  let summary = 'Check the grouped results in summary.json before comparing performance.'
  if (transfer?.improvementPercent != null) {
    summary =
      transfer.improvementPercent === 0
        ? 'The two builds transferred the same median number of bytes.'
        : 'The optimized catalogue transferred ' +
          format(Math.round(Math.abs(transfer.improvementPercent) * 10) / 10) +
          '% ' +
          (transfer.improvementPercent > 0 ? 'fewer' : 'more') +
          ' bytes at the median.'
    if (paint?.delta != null)
      summary +=
        ' Median LCP moved from ' +
        format(Math.round(paint.baseline)) +
        ' ms to ' +
        format(Math.round(paint.optimized)) +
        ' ms.'
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AccessLearn Campus · Research findings</title>
  <style>*{box-sizing:border-box}body{margin:auto;padding:2rem 4%;max-width:66rem;color:#172b49;background:#f5f8fd;font:1rem/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
  header,section{background:white;border:1px solid #d7e2ef;border-radius:18px;padding:clamp(1rem,3vw,2rem);margin-bottom:1rem}
  header{background:#152d50;color:#fff}header b{color:#88f3d1;font-size:.86rem;letter-spacing:.08em}
  h1,h2{line-height:1.15;letter-spacing:-.025em;margin:.6rem 0}h1{font-size:clamp(1.8rem,4vw,2.8rem)}small{color:#4b637e}
  .scroll{max-width:100%;overflow:auto}table{width:100%;border-collapse:collapse;min-width:36rem}td,th{border-bottom:1px solid #dce3ec;padding:.6rem;text-align:right;font-variant-numeric:tabular-nums}th:first-child{text-align:left}thead{background:#edf3fe}p:last-child{margin-bottom:0}
  @media print{body{background:white;padding:0}header,header b{background:white;color:black}section{break-inside:avoid}table{min-width:0;font-size:.8rem}}</style></head><body>
  <header><b>ACCESSLEARN CAMPUS · PROJECT 681</b><h1>Course catalogue research findings</h1>
  <p>${summary} The results describe repeated simulated visits to the public catalogue on a local server.</p></header>
  <main><section><h2>What changed between builds?</h2>
  <p>The baseline loaded the measurement pages and audit engine with the application. The optimized build deferred them until needed. Both versions offered the same catalogue and deferred the coding editor. Opening an audit later still incurs a download.</p>
  ${
    g
      ? `<p>Each cell shows the median and the observed range for ${g.baseline} baseline and ${g.optimized} optimized runs. The last column subtracts the baseline from the optimized median. Lower values favour the optimized build for timings, bytes and layout shift. Higher scores are better.</p>
  <div class="scroll" tabindex="0" role="region" aria-label="Measured values"><table><thead><tr><th scope="col">Metric</th><th scope="col">Baseline</th><th scope="col">Optimized</th><th scope="col">Difference</th></tr></thead><tbody>${rows}</tbody></table></div>`
      : '<p>The conditions differed. Use the individual comparison groups in summary.json.</p>'
  }
  <p>LCP measures when the largest visible content was painted. FCP measures when any content was first painted. Total blocking time estimates delays from long tasks. CLS describes unexpected layout movement.</p></section>
  <section><h2>Accessibility and keyboard checks</h2><p>Across ${scans.length} automated page-state scans, axe reported ${issues} rule violations. ${review} states had checks requiring human review. Inspect the incomplete section of each axe report, including contrast over gradients and editor symbols. The code preview itself is learner-authored and outside the editor scan.</p>
  <p>The browser workflow recorded ${results.reflow.length} narrow-layout checks at 320 CSS pixels. ${results.reflow.filter((r) => r.font === '32px').length} used the largest in-app text setting. Manual screen-reader and physical-device testing are still needed.</p></section>
  <section><h2>Limits of this experiment</h2><p>The runner alternated baseline and optimized builds using fresh Chromium processes, local sample data and Lighthouse mobile simulation. The experiment covers a single route and machine. Differences in page timing may be affected by machine load and caching. The runs provide no statistical significance test.</p>
  <p>The two React Profiler recordings check that measurement works. They do not establish a performance trend. These results cannot prove accessibility conformance, savings in battery energy or an improvement in learning outcomes.</p>
  <p>See Protocol.md in the research archives for the procedure. The performance and complete sets include the raw Lighthouse files, summary.json and metrics.csv.</p></section></main></body></html>`
}
