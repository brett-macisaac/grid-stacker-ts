// Bundle the production assets into a file playable straight from disk.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const read = (file) => readFileSync('dist/' + file, 'utf8')
const data = (file, type) =>
  'data:' + type + ';base64,' + readFileSync('dist/' + file).toString('base64')
const assets = readdirSync('dist/assets')
const samples = {}
for (const file of readdirSync('dist/sounds')) {
  samples[file] = data(
    'sounds/' + file,
    file.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg',
  )
}
const main = assets.find((f) => /^index-.*\.js$/.test(f))
const css = assets.find((f) => f.endsWith('.css'))
const styles = read('assets/' + css).replace(
  /url\((?:\.\/)?([\w.-]+\.(woff2?))\)/g,
  (_, font, type) => 'url(' + data('assets/' + font, 'font/' + type) + ')',
)
const mark = data('mark.svg', 'image/svg+xml')
const js = read('assets/' + main)
  .replaceAll('./mark.svg', mark)
  .replace(/<\/script/gi, '<\\/script')
const html = read('index.html')
  .replace(/<script[^>]+><\/script>|<link[^>]+>/g, '')
  .replace('</head>', () => '<style>' + styles + '</style></head>')
  .replace(
    '</body>',
    () =>
      '<script>window.samples=' +
      JSON.stringify(samples) +
      '</script><script type="module">' +
      js +
      '</script></body>',
  )
writeFileSync('Grid Stacker.html', html)
