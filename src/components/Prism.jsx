import { useEffect, useRef } from 'react'
import { useSelector } from 'react-redux'
export function Ambient() {
  return (
    <div className="ambient" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <div />
    </div>
  )
}
export function ReadingGuide() {
  const guide = useSelector((s) => s.accessibility.readingGuide)
  const ref = useRef(null)
  useEffect(() => {
    if (guide === 'off') return
    const element = ref.current
    function move(y) {
      element.style.top = y + 'px'
      element.hidden = false
    }
    function pointer(e) {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') move(e.clientY)
    }
    function keyboard(e) {
      if (e.key === 'Escape') element.hidden = true
    }
    function focus(e) {
      if (e.target !== document.body && e.target.getBoundingClientRect) {
        const rect = e.target.getBoundingClientRect()
        move(rect.top + Math.min(rect.height, 70) / 2)
      }
    }
    function hide() {
      element.hidden = true
    }
    window.addEventListener('pointermove', pointer)
    window.addEventListener('focusin', focus)
    window.addEventListener('keydown', keyboard)
    document.addEventListener('mouseleave', hide)
    return () => {
      window.removeEventListener('pointermove', pointer)
      window.removeEventListener('focusin', focus)
      window.removeEventListener('keydown', keyboard)
      document.removeEventListener('mouseleave', hide)
    }
  }, [guide])
  return guide !== 'off' ? (
    <div aria-hidden="true" className={'read-guide ' + guide} key={guide} ref={ref} hidden />
  ) : null
}
export function Prism() {
  function tilt(e) {
    if (
      e.pointerType !== 'mouse' ||
      document.documentElement.matches('.reduce-motion,.pref-pauseDecorations') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    const box = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--rx', (0.5 - (e.clientY - box.top) / box.height) * 12 + 'deg')
    e.currentTarget.style.setProperty('--ry', ((e.clientX - box.left) / box.width - 0.5) * 18 + 'deg')
  }
  return (
    <div
      className="prism"
      aria-hidden="true"
      onPointerMove={tilt}
      onPointerLeave={(e) => {
        e.currentTarget.style.removeProperty('--rx')
        e.currentTarget.style.removeProperty('--ry')
      }}
    >
      <svg viewBox="0 0 520 372" fill="none" focusable="false">
        <defs>
          <linearGradient id="cap-top" x1="0" y1="0" x2="1" y2=".8">
            <stop stopColor="#d5f8ff" />
            <stop offset=".24" stopColor="#85b8ff" />
            <stop offset=".58" stopColor="#6b60ec" />
            <stop offset="1" stopColor="#eaa3fe" />
          </linearGradient>
          <linearGradient id="cap-side">
            <stop stopColor="#9f83ff" />
            <stop offset=".45" stopColor="#4534c1" />
            <stop offset=".64" stopColor="#282085" />
            <stop offset="1" stopColor="#4b4dcf" />
          </linearGradient>
          <linearGradient id="slab">
            <stop stopColor="#c4fcff" />
            <stop offset=".43" stopColor="#81bafe" />
            <stop offset=".52" stopColor="#90a0ed" />
            <stop offset="1" stopColor="#c9fffb" />
          </linearGradient>
          <linearGradient id="slab-edge">
            <stop stopColor="#ce8eff" />
            <stop offset=".36" stopColor="#7769ed" />
            <stop offset=".54" stopColor="#312293" />
            <stop offset=".96" stopColor="#8c87fa" />
            <stop offset="1" stopColor="#dad6ff" />
          </linearGradient>
          <linearGradient id="mint-edge">
            <stop stopColor="#76ffdd" />
            <stop offset=".44" stopColor="#33b8cb" />
            <stop offset=".5" stopColor="#066797" />
            <stop offset="1" stopColor="#71f4ff" />
          </linearGradient>
          <linearGradient id="gold" x1="0" y1="0" x2=".8" y2="1">
            <stop stopColor="#fff8ce" />
            <stop offset=".5" stopColor="#ffd474" />
            <stop offset="1" stopColor="#ff9163" />
          </linearGradient>
          <radialGradient id="glow">
            <stop stopColor="#6acfff" stopOpacity=".85" />
            <stop offset=".65" stopColor="#6367ff" stopOpacity=".32" />
            <stop offset="1" stopColor="#9e8cff" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="orb" cx=".3" cy=".12" r=".96">
            <stop stopColor="#fff" />
            <stop offset=".25" stopColor="#68f7ff" />
            <stop offset=".64" stopColor="#5c7cff" />
            <stop offset="1" stopColor="#c37bff" />
          </radialGradient>
          <linearGradient id="glass" x1="0" y1="0" x2=".95" y2="1">
            <stop stopColor="white" stopOpacity=".5" />
            <stop offset=".62" stopColor="#cad9ff" stopOpacity=".12" />
            <stop offset="1" stopColor="#d7caff" stopOpacity=".38" />
          </linearGradient>
          <linearGradient id="line">
            <stop stopColor="#b3fbff" />
            <stop offset=".5" stopColor="#ffffff" stopOpacity=".3" />
            <stop offset="1" stopColor="#a2fbff" />
          </linearGradient>
          <path id="star" fill="#edfaff" d="M0-12Q1-1 10 0Q1 1 0 12Q-1 1-10 0Q-1-1 0-12Z" />
          <g id="book">
            <path
              d="M110 206 Q101 211 112 218 L247 283 Q259 289 274 282 L410 216Q418 210 410 205L276 146Q260 139 244 146Z"
              fill="url(#slab-edge)"
              stroke="#d4d5ff"
            />
            <path d="M115 187L255 248L404 186V208L269 273Q258 277 248 272L115 210Z" fill="url(#slab)" />
            <path
              d="M115 193L250 257M115 200L250 264M275 261L397 203"
              stroke="#545fac"
              strokeOpacity=".52"
            />
            <path d="M107 184V207Q108 213 117 216L242 277V249Z" fill="currentColor" />
            <path
              d="M108 182Q103 187 114 193L248 257Q258 262 272 256L411 190Q416 185 411 181L273 118Q261 112 248 118Z"
              fill="currentColor"
              stroke="#e4f4ff"
              strokeWidth="1.7"
            />
            <path
              d="M128 179L253 123Q260 120 269 124L394 181"
              stroke="white"
              strokeOpacity=".45"
              strokeWidth="2"
            />
            <path
              d="M130 201L130 213M138 205L138 217M213 241V252"
              stroke="#fff"
              strokeOpacity=".75"
              strokeWidth="3"
            />
          </g>
        </defs>
        <ellipse cx="268" cy="189" rx="253" ry="184" fill="url(#glow)" />
        <g className="orbit">
          <ellipse
            cx="259"
            cy="190"
            rx="244"
            ry="114"
            transform="rotate(-22 259 190)"
            stroke="url(#line)"
            strokeOpacity=".66"
          />
          <ellipse
            cx="259"
            cy="184"
            rx="228"
            ry="122"
            transform="rotate(19 259 184)"
            stroke="#b0faff"
            strokeDasharray="2 9"
            strokeOpacity=".8"
          />
        </g>
        <ellipse cx="264" cy="310" rx="158" ry="35" fill="#151166" opacity=".32" />
        <g className="book-float">
          <use href="#book" transform="translate(0 57)" color="#7761e9" />
          <use href="#book" transform="translate(1 26) rotate(-6 260 206)" color="#1fbcc0" />
          <path d="M335 252L335 286L347 271L363 271V238Z" fill="url(#gold)" />
          <use href="#book" transform="translate(0 -8)" color="#544ce5" />
          <path
            d="M135 172L246 123Q258 118 270 123L388 176L272 230Q257 237 245 230Z"
            fill="url(#cap-top)"
            opacity=".45"
          />
        </g>
        <g className="cap-float">
          <path
            d="M167 107L171 175Q257 228 350 175L354 107Z"
            fill="url(#cap-side)"
            stroke="#9e9bfc"
            strokeWidth="2"
          />
          <path d="M170 168Q258 220 351 168" stroke="url(#slab)" strokeWidth="4" />
          <path
            d="M99 99L100 110Q100 113 107 117L246 180Q260 186 274 180L414 117Q420 114 420 109V99Z"
            fill="url(#cap-side)"
            stroke="#bcc8ff"
            strokeWidth="1.4"
          />
          <path
            d="M104 94L247 34Q259 29 273 34L416 94Q426 99 416 104L274 167Q261 173 247 167L104 104Q94 99 104 94Z"
            fill="url(#cap-top)"
            stroke="url(#line)"
            strokeWidth="2.5"
          />
          <path
            d="M113 99L249 42Q260 37 271 42L405 99L272 156Q258 162 247 156Z"
            stroke="white"
            opacity=".29"
          />
          <path
            d="M257 97L161 119Q144 123 145 143L145 179"
            stroke="url(#gold)"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <ellipse cx="260" cy="96" rx="14" ry="7" fill="url(#gold)" stroke="#fff6bb" />
          <g className="tassel">
            <path d="M145 169L134 212Q144 218 156 212L150 169Z" fill="url(#gold)" />
            <path d="M145 181L143 211M149 184L151 211" stroke="#dc6c45" />
            <circle cx="146" cy="171" r="7" fill="#ffe188" />
          </g>
        </g>
        <g className="chip-float">
          <g transform="translate(38 116) rotate(-13)">
            <rect
              width="70"
              height="66"
              rx="18"
              fill="url(#glass)"
              stroke="url(#line)"
              strokeWidth="1.4"
            />
            <path
              d="M23 23L13 33L23 43M47 23L57 33L47 43M39 18L31 49"
              stroke="white"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
        <g className="chip-float delay">
          <g transform="translate(418 168) rotate(12)">
            <rect
              width="68"
              height="68"
              rx="19"
              fill="url(#glass)"
              stroke="url(#line)"
              strokeWidth="1.5"
            />
            <path
              d="M18 35L30 46L51 21"
              stroke="#9dffe4"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
        <g className="twinkles">
          <use href="#star" x="87" y="248" />
          <use href="#star" x="355" y="38" />
          <use href="#star" x="445" y="273" />
          <use href="#star" x="142" y="52" />
        </g>
        <circle cx="426" cy="67" r="13" fill="url(#orb)" />
        <circle cx="62" cy="222" r="7" fill="url(#orb)" />
        <circle cx="345" cy="330" r="7" fill="url(#orb)" />
      </svg>
    </div>
  )
}
