// Sample teaching material, not an accredited curriculum.
export const sid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
export {defaultPreferences} from './preferences.mjs'
const material = [
 ['Web Accessibility Fundamentals','Learn semantic HTML, keyboard navigation, alt text and accessible forms.','Beginner',[
  ['A usable foundation',[
   ['Structure with meaning','Use a meaningful document structure. Give each page a descriptive heading, then arrange sections in a logical hierarchy. Use a button for an action and a link for navigation.\n\nLandmarks such as header, navigation and main help people move through a page. A skip link lets keyboard users move directly to the main content.\n\nTry it: press Tab from the top of this page and activate Skip to main content.'],
   ['Keyboard and focus','Every essential action should work without a mouse. Tab moves between controls; Enter activates links and buttons; Space activates buttons and checkboxes.\n\nKeep focus visible. When a route changes, move focus to its heading. Do not trap focus except within an appropriate modal dialog that has a reliable close action.\n\nTry it: use only the keyboard to open another lesson and return.']
  ],'Which element should submit a form?',['A button','A clickable paragraph','A decorative span'],0],
  ['Content people can understand',[
   ['Images and alternatives','Describe an informative image with alternative text that communicates its purpose in context. Decorative images should have an empty alt attribute so assistive technology can skip them.\n\nDo not put essential instructions only in an image.'],
   ['Forms and feedback','Associate each input with a visible label. Explain expected formats before submission. When validation fails, identify the field and explain how to fix it.\n\nAnnounce status updates without stealing focus. Do not communicate success or failure using colour alone.']
  ],'What should a decorative image usually use?',['A long filename','An empty alt attribute','A missing label'],1]
 ]],
 ['Inclusive UI Design','Build readable interfaces with clear contrast, resilient layouts and touch-friendly controls.','Beginner',[
  ['Reading comfortably',[
   ['Readable typography','Use a readable default text size and allow browser zoom. Relative units let text respond to preferences. Lines should be comfortably spaced and paragraphs should not stretch across a very wide screen.\n\nTry increasing text size to 200 percent in Accessibility. Check that controls remain reachable.'],
   ['Contrast and meaning','Text and controls need enough contrast against their backgrounds. High contrast mode is a preference, not a replacement for an accessible default design.\n\nError messages should include text, not only a red border. Selected navigation should communicate its state programmatically.']
  ],'Which is a reliable error indicator?',['Red alone','An animation alone','Clear text associated with the field'],2],
  ['Mobile interaction',[
   ['Reflow and touch','A responsive layout should reflow at narrow widths without hiding important content. Let navigation wrap or collapse with a clearly labelled menu button.\n\nGive controls generous target areas and space between nearby actions. Avoid drag-only interactions.'],
   ['Motion preferences','Some people experience discomfort with animation. Respect prefers-reduced-motion and offer a visible setting.\n\nUse transitions sparingly and never make animation necessary to understand a task. Reduced motion should preserve information and control.']
  ],'What must reduced motion preserve?',['Essential information and controls','Every animation','Only colours'],0]
 ]],
 ['Accessible React Interfaces','Use reusable components and predictable Redux state to support accessible learning.','Intermediate',[
  ['Predictable interface state',[
   ['A shared preference store','Redux Toolkit centralizes state changes into actions and reducers. Components subscribe to the state they need and update when it changes.\n\nThis consistency supports preferences across routes. Redux itself does not establish accessibility compliance: semantics, focus management and testing remain necessary.'],
   ['Async loading states','A request can be loading, successful or unsuccessful. Represent each state explicitly and preserve input when a request fails.\n\nUse a status announcement for completion and an actionable error on failure. Do not show a successful save until the server confirms it.']
  ],'Does Redux alone make a page WCAG compliant?',['Yes','No','Only on desktop'],1],
  ['Measuring responsibly',[
   ['Automated and manual checks','Automated tools find some classes of accessibility problems, not every issue. Combine them with keyboard use, screen-reader testing and task-based evaluation.\n\nRecord the routes and states tested. A score is not a certificate of conformance.'],
   ['Performance evidence','Compare identical tasks under documented device, network and cache conditions. Repeat runs and report medians and spread instead of selecting the best result.\n\nJavaScript time and transfer size are resource-use proxies. They are not direct measurements of battery energy.']
  ],'How should an optimization be evaluated?',['One best run','Invented scores','Repeated comparable measurements'],2]
 ]]
]
export const sampleCourses = material.map(([title,description,level,modules],ci)=>({
 id:sid(ci+1),title,description,level,published:true,
 modules:modules.map(([mt,lessons,prompt,options,correct],mi)=>({
  id:sid(100+ci*10+mi),title:mt,position:mi+1,
  lessons:lessons.map(([lt,content],li)=>({id:sid(1000+ci*100+mi*10+li),title:lt,content,transcript:'',video_url:'',captions_url:'',position:li+1})),
  quiz:{id:sid(2000+ci*10+mi),title:mt+' — knowledge check',pass_percent:50,questions:[
   {id:sid(3000+ci*10+mi),prompt,options:options.map((text,oi)=>({id:sid(4000+ci*100+mi*10+oi),text,is_correct:oi===correct}))}
  ]}
 }))
}))
export function publicCourse(c) {
 return {...c,lessons_count:c.modules.reduce((n,m)=>n+m.lessons.length,0),modules:c.modules.map(m=>({...m,lessons:m.lessons.map(({id,title,position})=>({id,title,position})),quiz:m.quiz?{id:m.quiz.id,title:m.quiz.title,pass_percent:m.quiz.pass_percent}:null}))}
}
