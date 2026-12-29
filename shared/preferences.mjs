export const choices = {
  typeface: ['standard', 'system', 'serif', 'mono'],
  wordSpacing: [0, 0.08, 0.16, 0.24],
  measure: ['standard', 'narrow', 'wide'],
  tint: ['default', 'warm', 'cool', 'sage'],
  accent: ['indigo', 'teal', 'berry', 'cobalt'],
  readingGuide: ['off', 'line', 'spotlight'],
  voiceRate: [0.75, 1, 1.25, 1.5, 2],
}
export const switches = [
  'boldText',
  'underlineLinks',
  'highlightLinks',
  'largeControls',
  'largeCursor',
  'reduceTransparency',
  'simpleView',
  'pauseDecorations',
  'showShortcuts',
  'openTranscripts',
  'paragraphSpacing',
  'monochrome',
]
export const defaultPreferences = {
  fontScale: 1,
  darkMode: false,
  highContrast: false,
  reducedMotion: false,
  enhancedFocus: true,
  lineSpacing: 1.65,
  letterSpacing: 0,
  captionsEnabled: true,
  ...Object.fromEntries(Object.entries(choices).map(([name, list]) => [name, list[0]])),
  ...Object.fromEntries(switches.map((key) => [key, false])),
  voiceRate: 1,
}
export function extras(input = {}) {
  const result = {}
  for (const [key, values] of Object.entries(choices))
    result[key] = values.includes(input[key]) ? input[key] : defaultPreferences[key]
  for (const key of switches) result[key] = input[key] === true
  return result
}
