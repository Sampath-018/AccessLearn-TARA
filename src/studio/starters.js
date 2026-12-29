const style = `* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  color: #18294a;
  background: #edf2ff;
  font-family: system-ui, sans-serif;
  text-align: center;
}
main {
  border-radius: 24px;
  padding: 36px 24px;
  width: min(100%, 370px);
  box-shadow: 0 12px 40px #13286112;
  background: white;
}
small {
  color: #4d47ad;
  text-transform: uppercase;
  letter-spacing: .12em;
  font-weight: 700;
}
h1 { margin: 14px 0; font-size: 1.6rem; }
output {
  display: block;
  font-size: 3rem;
  font-weight: 700;
  margin: 18px auto;
}
button {
  margin: 5px;
  background: #244ccc;
  color: white;
  border: none;
  font: inherit;
  font-weight: 600;
  border-radius: 12px;
  padding: 14px 20px;
  cursor: pointer;
}
button:focus-visible { outline: 4px solid #b54613; outline-offset: 3px; }
button:hover { background: #142f91; }
#reset { color: #233961; background: #e3eaff; }
`
export const templates = {
  counter: [
    'Accessible counter',
    `    <small>Interactive demo</small>
    <h1>Count your clicks</h1>
    <output id="count" aria-live="polite">0</output>
    <button id="add">Add one</button>
    <button id="reset">Reset</button>`,
    `const count = document.querySelector('#count')
let total = 0

function update(value) {
  total = value
  count.value = total
  console.log('Count', total)
}

document.querySelector('#add').onclick = () => update(total + 1)
document.querySelector('#reset').onclick = () => update(0)
console.log('Counter ready')
`,
  ],
  quiz: [
    'Quick quiz',
    `    <small>Check your knowledge</small>
    <h1>Which element is a link?</h1>
    <button>&lt;a&gt;</button>
    <button>&lt;em&gt;</button>
    <p role="status"></p>`,
    `const result = document.querySelector('[role=status]')
for (const button of document.querySelectorAll('button')) {
  button.onclick = () => {
    const correct = button.textContent === '<a>'
    result.textContent = correct ? 'Correct! Add an href.' : 'Try again.'
    console.log(button.textContent, correct)
  }
}
`,
  ],
  blank: ['Untitled project', '    <h1>Hello, world!</h1>', "console.log('Hello, world!')\n"],
}
export function starter(key = 'counter') {
  const [title, body, script] = templates[key]
  const markup =
    '<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>' +
    title +
    '</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <main>\n' +
    body +
    '\n  </main>\n  <script src="app.js"></script>\n</body>\n</html>\n'
  return {
    title,
    files: [
      { name: 'index.html', content: markup },
      { name: 'style.css', content: key === 'blank' ? 'body { font-family: system-ui; }\n' : style },
      { name: 'app.js', content: script },
    ],
  }
}
