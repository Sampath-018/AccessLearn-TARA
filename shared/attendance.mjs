export const statuses = {
  unmarked: 'Unmarked',
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  excused: 'Excused',
}
export function totals(entries) {
  const counts = { present: 0, late: 0, absent: 0, excused: 0, unmarked: 0 }
  for (const item of entries) counts[item.status]++
  const attended = counts.present + counts.late
  const counted = attended + counts.absent
  return {
    ...counts,
    attended,
    counted,
    rate: counted ? Math.round((attended * 1000) / counted) / 10 : null,
  }
}
export const rateText = (n) => (n == null ? '—' : n + '%')
export function byStudent(entries) {
  const grouped = new Map()
  for (const e of entries) {
    if (!grouped.has(e.student_id)) grouped.set(e.student_id, [])
    grouped.get(e.student_id).push(e)
  }
  return [...grouped.values()]
    .map((items) => ({
      student_id: items[0].student_id,
      name: items[0].name,
      email: items[0].email,
      ...totals(items),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
