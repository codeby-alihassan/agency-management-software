// Draws public/notify/*.png: a white symbol on a coloured rounded tile, one per kind of notification.
// Needs Playwright with Chromium. Run: node scripts/notify-icons.cjs
const { chromium } = require('playwright')
const { createElement } = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const L = require('lucide-react')

const icons = {
  in: ['ArrowDownLeft', '#34D399', '#0E9F6E'], out: ['ArrowUpRight', '#FB7185', '#E11D48'], money: ['Wallet', '#2DD4BF', '#0F8F83'],
  split: ['PieChart', '#A78BFA', '#7C3AED'], task: ['ListChecks', '#60A5FA', '#2563EB'], idea: ['Lightbulb', '#FCD34D', '#F59E0B'],
  project: ['FolderKanban', '#818CF8', '#4F46E5'], people: ['Users', '#38BDF8', '#0284C7'], doc: ['FileText', '#FDBA74', '#EA580C'],
  reply: ['MessageCircle', '#4ADE80', '#16A34A'], voice: ['Mic', '#F472B6', '#DB2777'], goal: ['Target', '#F87171', '#DC2626'],
  meeting: ['CalendarDays', '#F87171', '#E0453A'], settings: ['Settings', '#94A3B8', '#475569'], bell: ['Bell', '#5B8CFF', '#17B890'],
}

;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 192, height: 192 } })
  for (const [name, [glyph, a, z]] of Object.entries(icons)) {
    const svg = renderToStaticMarkup(createElement(L[glyph], { size: 108, color: '#fff', strokeWidth: 2.2 }))
    await p.setContent(`<body style="margin:0"><div style="width:192px;height:192px;border-radius:44px;display:grid;place-items:center;background:linear-gradient(160deg,${a},${z})">${svg}</div>`)
    await p.screenshot({ path: `public/notify/${name}.png`, omitBackground: true })
  }
  await b.close()
})()
