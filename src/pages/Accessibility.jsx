import { useState } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import {
  Type,
  Contrast,
  MousePointer2,
  AudioLines,
  Sparkles,
  ScanEye,
  Bookmark,
  Save,
} from 'lucide-react'
import { PageHeading, Feedback } from '../components/Common'
import { updatePreference, resetPreferences, setPreferences } from '../store'
import { api } from '../services/api'
import { defaultPreferences } from '../../shared/preferences.mjs'
import { preferenceValues, accessibilityPresets as presets } from '../../shared/accessibility-controls.mjs'
import Listen from '../components/Listen'

const optionLabels = {
  typeface: ['DM Sans', 'Device font', 'Serif', 'Monospace'],
  wordSpacing: ['Default', 'Wider', 'Extra wide', 'Maximum'],
  measure: ['Standard', 'Narrow', 'Wide'],
  tint: ['Daylight', 'Warm paper', 'Cool mist', 'Soft sage'],
  accent: ['Indigo', 'Teal', 'Berry', 'Cobalt'],
  readingGuide: ['Off', 'Follow with a line', 'Dim surrounding text'],
  voiceRate: ['0.75×', '1×', '1.25×', '1.5×', '2×'],
  lineSpacing: ['Comfortable · 1.5', 'Default · 1.65', 'Spacious · 2', 'Extra spacious · 2.2'],
  letterSpacing: ['Default', 'Wider', 'Extra wide'],
}
const values = preferenceValues
const groups = [
  [
    Type,
    'Text and spacing',
    [
      ['typeface', 'Reading font'],
      ['lineSpacing', 'Line spacing'],
      ['letterSpacing', 'Letter spacing'],
      ['wordSpacing', 'Word spacing'],
      ['boldText', 'Bolder text'],
      ['paragraphSpacing', 'Extra paragraph spacing'],
    ],
  ],
  [
    Contrast,
    'Colour and contrast',
    [
      ['tint', 'Page tint'],
      ['accent', 'Action colour'],
      ['darkMode', 'Dark mode'],
      ['highContrast', 'High contrast'],
      ['monochrome', 'Grayscale colours'],
      ['reduceTransparency', 'Solid backgrounds instead of glass'],
    ],
  ],
  [
    MousePointer2,
    'Keyboard and pointer',
    [
      ['enhancedFocus', 'Enhanced focus outline'],
      ['largeControls', 'Larger controls'],
      ['largeCursor', 'Larger pointer'],
      ['underlineLinks', 'Underline links'],
      ['highlightLinks', 'Highlight text links'],
      ['showShortcuts', 'Show skip link at the top'],
    ],
  ],
  [
    ScanEye,
    'Reading and motion',
    [
      ['measure', 'Lesson text width'],
      ['readingGuide', 'Reading guide'],
      ['simpleView', 'Simplified layout'],
      ['reducedMotion', 'Reduce motion'],
      ['pauseDecorations', 'Pause background animations'],
    ],
  ],
  [
    AudioLines,
    'Audio and video',
    [
      ['voiceRate', 'Read-aloud speed'],
      ['captionsEnabled', 'Show available captions and transcripts'],
      ['openTranscripts', 'Always expand lesson transcripts'],
    ],
  ],
]
const sample =
  'A clear heading helps you find the next lesson. Try changing the font and spacing, then listen to this sample.'
export default function Accessibility() {
  const p = useSelector((s) => s.accessibility),
    user = useSelector((s) => s.auth.user),
    dispatch = useDispatch()
  const [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false)
  function changed() {
    setError('')
    setMessage(
      user ? 'Changes applied. Save to keep them on your account.' : 'Preferences saved in this browser.'
    )
  }
  function set(key, value) {
    dispatch(updatePreference({ key, value }))
    changed()
  }
  async function sync(load) {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      if (load) dispatch(setPreferences((await api('/preferences')).preferences))
      else await api('/preferences', { method: 'PUT', body: p })
      setMessage(load ? 'Saved preferences loaded.' : 'Preferences saved to your account.')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const actions = (
    <div className="row-actions">
      {user && (
        <>
          <button onClick={() => sync(false)} disabled={busy}>
            <Save size={16} />
            Save to account
          </button>
          <button className="secondary" onClick={() => sync(true)} disabled={busy}>
            Load saved preferences
          </button>
        </>
      )}
      <button
        className="text-button"
        disabled={busy}
        onClick={() => {
          dispatch(resetPreferences())
          changed()
        }}
      >
        Restore defaults
      </button>
    </div>
  )
  return (
    <div className="access-page">
      <PageHeading eyebrow="Personalise AccessLearn" title="Accessibility preferences">
        Choose a preset or customise 27 settings.{' '}
        {user
          ? 'Changes are live. Save to keep them after sign-in.'
          : 'Changes are stored on this browser. Sign in to sync across devices.'}
      </PageHeading>
      <section className="panel presets">
        <h2>
          <Sparkles size={20} /> Quick presets
        </h2>
        <p className="muted">
          Each preset starts from the defaults. You can change any setting afterwards.
        </p>
        <div className="row-actions">
          {presets.map(([label, changes]) => (
            <button
              disabled={busy}
              key={label}
              className="secondary small"
              onClick={() => {
                dispatch(setPreferences({ ...defaultPreferences, ...changes }))
                changed()
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
      <section className="panel access-sample reading">
        <p className="eyebrow">
          <Bookmark size={16} /> Live preview
        </p>
        <h2>Read at your own pace</h2>
        <p>{sample}</p>
        <Listen text={sample} rate={p.voiceRate} />
      </section>
      <div className="settings-grid access-grid">
        {groups.map(([Icon, title, items], idx) => (
          <section key={title} className="panel">
            <h2>
              <Icon size={21} />
              {title}
            </h2>
            <fieldset className="plain-field stack" disabled={busy}>
              <legend className="sr-only">{title}</legend>
              {idx === 0 && (
                <label>
                  Text size — {Math.round(p.fontScale * 100)}%
                  <input
                    type="range"
                    min="1"
                    max="2"
                    step=".1"
                    value={p.fontScale}
                    aria-valuetext={Math.round(p.fontScale * 100) + '%'}
                    onChange={(e) => set('fontScale', Number(e.target.value))}
                  />
                </label>
              )}
              {items.map(([key, label]) =>
                values[key] ? (
                  <label key={key}>
                    {label}
                    <select
                      value={key === 'letterSpacing' && p[key] ? String(p[key]).slice(1) : p[key]}
                      onChange={(e) =>
                        set(
                          key,
                          typeof defaultPreferences[key] === 'number'
                            ? Number(e.target.value)
                            : e.target.value
                        )
                      }
                    >
                      {values[key].map((v, i) => (
                        <option value={key === 'letterSpacing' && v ? String(v).slice(1) : v} key={v}>
                          {optionLabels[key][i]}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label key={key} className="check-row">
                    <input
                      type="checkbox"
                      checked={p[key]}
                      onChange={(e) => set(key, e.target.checked)}
                    />
                    {label}
                  </label>
                )
              )}
            </fieldset>
            {idx === 1 && (
              <p className="muted">
                High contrast overrides the colour scheme. Page tints apply in light mode.
              </p>
            )}
            {idx === 3 && (
              <p className="muted">
                Move the mouse or use Tab to guide your reading. Escape hides the guide. Your device’s
                reduced-motion setting takes priority.
              </p>
            )}
            {idx === 4 && (
              <p className="muted">
                Read aloud uses your browser’s speech service when available. Captions and transcripts
                depend on the lesson materials.
              </p>
            )}
          </section>
        ))}
        <section className="panel">
          <h2>Using AccessLearn</h2>
          <p>
            Press Tab to move between controls. Use Enter to follow links and Space to activate
            checkboxes. The skip link moves focus to the main content.
          </p>
          <p>
            Code studio keeps a dark editing theme. Projects use their own styles. The interface respects
            reduced motion, keyboard focus and text size.
          </p>
          <h3>Accessibility statement</h3>
          <p>
            Testing covers selected pages and keyboard tasks. Screen-reader, device and manual reviews
            are still needed before claiming conformance.
          </p>
        </section>
      </div>
      <div className="prefs-actions panel">
        {actions}
        <Feedback error={error} message={message} />
      </div>
    </div>
  )
}
