// The measurable layout rules. `measurePage` runs inside the page (Playwright `evaluate`) and
// returns one entry per broken rule; it has no imports and touches nothing outside the DOM.

/**
 * @param {{ scope?: string, rules?: string[], scale: number[], minInset: number, minTarget: number }} options
 */
export function measurePage(options) {
  const { scale, minInset, minTarget } = options
  const rules = new Set(
    options.rules ?? ['inset', 'gaps', 'overflow', 'targets', 'icons', 'rows', 'touching', 'wrap'],
  )
  const root = options.scope ? document.querySelector(options.scope) : document.body
  const problems = []
  if (!root) return [{ rule: 'scope', where: options.scope, detail: 'scope not found' }]

  const viewport = { width: document.documentElement.clientWidth, height: window.innerHeight }
  const r1 = (n) => Math.round(n * 10) / 10

  /** A short, stable name for an element in the report. */
  const describe = (el) => {
    if (el?.nodeType !== 1) return String(el)
    const label =
      el.getAttribute('aria-label') ||
      el.getAttribute('data-audit') ||
      (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    const role = el.getAttribute('role')
    return `${el.tagName.toLowerCase()}${role ? `[role=${role}]` : ''}${label ? ` "${label}"` : ''}`
  }

  const visible = (el) => {
    const style = getComputedStyle(el)
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return false
    const box = el.getBoundingClientRect()
    return box.width > 0 && box.height > 0
  }
  /** Hidden from sight: an ancestor is transparent, invisible, or the element is sr-only. */
  const seen = (el) => {
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < 0.05)
        return false
      if (style.clipPath && style.clipPath !== 'none' && node.getBoundingClientRect().width <= 1) return false
      if (node.hasAttribute('inert')) return false
    }
    const box = el.getBoundingClientRect()
    return box.width > 1 && box.height > 1
  }

  const alpha = (color) => {
    if (!color || color === 'transparent') return 0
    const match = /rgba?\(([^)]+)\)/.exec(color) || /color\(srgb ([^)]+)\)/.exec(color)
    if (!match) return 1
    const parts = match[1].split(/[\s,/]+/).filter(Boolean)
    return parts.length >= 4 ? Number(parts[3]) : 1
  }

  /** Elements that paint a visible box: a fill, a border, or an interactive hit area. */
  const isSurface = (el) => {
    if (el === document.body || el === document.documentElement || el.classList.contains('ts')) return false
    const style = getComputedStyle(el)
    if (alpha(style.backgroundColor) >= 0.02) return true
    const sides = ['Left', 'Right']
    if (
      sides.some(
        (side) => parseFloat(style[`border${side}Width`]) >= 1 && alpha(style[`border${side}Color`]) > 0.02,
      )
    )
      return true
    // An inset ring drawn with box-shadow (rows, inputs) is also an edge.
    if (/inset/.test(style.boxShadow) && /0px 0px 0px [1-9]/.test(style.boxShadow)) return true
    return false
  }
  /** A link inside a sentence (`data-inline-link`) is text that can be followed, not a control with padding. */
  const interactive = (el) =>
    !el.matches('[data-inline-link]') &&
    el.matches(
      'a[href], button, [role=button], [role=menuitem], [role=menuitemcheckbox], [role=option], [role=tab], summary',
    )

  /** The clipping box of an element's overflow ancestors (what of it can be seen). */
  const clipOf = (el) => {
    let box = { left: 0, top: 0, right: viewport.width, bottom: viewport.height }
    // A popup in the top layer is clipped by nothing it sits in, also when it is the box asked about.
    if (el.matches(':popover-open, :modal')) return box
    for (let node = el.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
        const rect = node.getBoundingClientRect()
        const left = rect.left + node.clientLeft
        const top = rect.top + node.clientTop
        box = {
          left: Math.max(box.left, style.overflowX !== 'visible' ? left : -1e9),
          right: Math.min(box.right, style.overflowX !== 'visible' ? left + node.clientWidth : 1e9),
          top: Math.max(box.top, style.overflowY !== 'visible' ? top : -1e9),
          bottom: Math.min(box.bottom, style.overflowY !== 'visible' ? top + node.clientHeight : 1e9),
        }
      }
      // A popup in the top layer (a menu opened from inside a scroller) is drawn above the page:
      // the boxes it sits in no longer clip it.
      if (node.matches(':popover-open, :modal')) break
    }
    return box
  }

  const within = (rect, clip) =>
    rect.right > clip.left + 0.5 &&
    rect.left < clip.right - 0.5 &&
    rect.bottom > clip.top + 0.5 &&
    rect.top < clip.bottom - 0.5
  const intersect = (a, b) => ({
    left: Math.max(a.left, b.left),
    right: Math.min(a.right, b.right),
    top: Math.max(a.top, b.top),
    bottom: Math.min(a.bottom, b.bottom),
  })

  /** Kit internals (vendored, not ours to restyle) are skipped by the scale rules. */
  const inKit = (el) => !!el.closest('[data-glass-host], [data-glass-toast], [data-glass-pick], [data-theme]')

  // 1. Text inset: every text box sits at least `minInset` px inside the box that paints around
  //    it (a highlighted row, a bordered field, a button), horizontally; 4 px vertically.
  if (rules.has('inset')) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const done = new Set()
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue
      const parent = node.parentElement
      if (!parent || !seen(parent) || parent.closest('script, style, svg, [aria-hidden=true] .sr-only'))
        continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const rects = [...range.getClientRects()].filter((rect) => rect.width > 0.5)
      if (!rects.length) continue
      let text = {
        left: Math.min(...rects.map((r) => r.left)),
        right: Math.max(...rects.map((r) => r.right)),
        top: Math.min(...rects.map((r) => r.top)),
        bottom: Math.max(...rects.map((r) => r.bottom)),
      }
      const clip = clipOf(parent)
      if (!within(text, clip)) continue
      text = intersect(text, clip)
      // The text's line box is taller than its ink; measure the ink band (cap height to baseline).
      const style = getComputedStyle(parent)
      const size = parseFloat(style.fontSize)
      let container = null
      for (let el = parent; el && el !== root.parentElement; el = el.parentElement) {
        if (isSurface(el) || interactive(el)) {
          container = el
          break
        }
      }
      if (!container || done.has(`${describe(container)}|${node.textContent}`)) continue
      done.add(`${describe(container)}|${node.textContent}`)
      const box = container.getBoundingClientRect()
      // Rows that bleed into a clipped gutter count only their visible part.
      const visibleBox = intersect(box, clipOf(container))
      const inset = {
        left: text.left - visibleBox.left,
        right: visibleBox.right - text.right,
        top: text.top + (parseFloat(style.lineHeight) - size) / 2 - visibleBox.top,
        bottom: visibleBox.bottom - (text.bottom - (parseFloat(style.lineHeight) - size) / 2),
      }
      const lineHeight = parseFloat(style.lineHeight) || size * 1.25
      const tooClose = []
      if (inset.left < minInset - 0.5) tooClose.push(`left ${r1(inset.left)}`)
      if (inset.right < minInset - 0.5 && style.textOverflow !== 'ellipsis')
        tooClose.push(`right ${r1(inset.right)}`)
      // Vertically, only within one-line boxes: a box that hugs a paragraph is a layout box.
      if (box.height < lineHeight * 2.5) {
        if (inset.top < 2) tooClose.push(`top ${r1(inset.top)}`)
        if (inset.bottom < 2) tooClose.push(`bottom ${r1(inset.bottom)}`)
      }
      if (tooClose.length)
        problems.push({
          rule: 'inset',
          where: describe(container),
          detail: `"${node.textContent.trim().slice(0, 30)}" is ${tooClose.join(', ')} px from its box edge (min ${minInset})`,
        })
    }
    // Fields: their text starts at their padding.
    for (const field of root.querySelectorAll(
      'input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea',
    )) {
      if (!seen(field)) continue
      const style = getComputedStyle(field)
      const left = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth)
      if (left < minInset - 0.5)
        problems.push({ rule: 'inset', where: describe(field), detail: `text starts ${r1(left)} px in` })
      // A placeholder must fit its field on one line (a textarea's cannot end in an ellipsis).
      if (field.placeholder && !field.value) {
        const context = document.createElement('canvas').getContext('2d')
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
        // Its laid-out width less borders and padding (a phone's browser can report a password
        // field's clientWidth short by its padding).
        const room =
          field.offsetWidth -
          parseFloat(style.borderLeftWidth) -
          parseFloat(style.borderRightWidth) -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight)
        const width = context.measureText(field.placeholder).width
        if (width > room + 0.5)
          problems.push({
            rule: 'overflow',
            where: describe(field),
            detail: `placeholder "${field.placeholder}" is ${r1(width)} px wide in ${r1(room)} px`,
          })
      }
    }
  }

  // 2. Gaps between siblings in a flow are on the spacing scale.
  if (rules.has('gaps')) {
    for (const el of root.querySelectorAll('*')) {
      if (inKit(el) || !visible(el)) continue
      const style = getComputedStyle(el)
      const block = style.display === 'block' || style.display === 'list-item'
      if (!/flex|grid/.test(style.display) && !block) continue
      const children = [...el.children].filter((child) => {
        const s = getComputedStyle(child)
        if (block && !/^(block|flex|grid|list-item)$/.test(s.display)) return false
        return (
          s.position !== 'absolute' &&
          s.position !== 'fixed' &&
          visible(child) &&
          !child.classList.contains('sr-only')
        )
      })
      if (children.length < 2) continue
      // Block flow stacks down, like a column.
      const row = block
        ? false
        : style.display.includes('flex')
          ? style.flexDirection.startsWith('row')
          : null
      for (let index = 1; index < children.length; index++) {
        const a = children[index - 1].getBoundingClientRect()
        const b = children[index].getBoundingClientRect()
        const reversed = style.flexDirection.endsWith('reverse')
        let gap
        if (row === true) gap = reversed ? a.left - b.right : b.left - a.right
        else if (row === false) gap = reversed ? a.top - b.bottom : b.top - a.bottom
        else {
          // Grid: siblings on one row are measured across, otherwise down.
          gap = Math.abs(a.top - b.top) < 1 ? b.left - a.right : b.top - a.bottom
        }
        if (gap < -0.5) continue // overlapping on purpose (wrapping, negative margins)
        // Wrapped flex lines and centred groups with free space between them are not gaps.
        if (
          row === true &&
          Math.abs(a.top - b.top) > 1 &&
          Math.abs(a.bottom - b.bottom) > 1 &&
          Math.abs(a.top + a.height / 2 - (b.top + b.height / 2)) > 1
        )
          continue
        if (gap > 48 + 0.5) continue // free space, not a gap
        if (!scale.some((step) => Math.abs(step - gap) <= 0.5))
          problems.push({
            rule: 'gaps',
            where: `${describe(children[index - 1])} → ${describe(children[index])}`,
            detail: `${r1(gap)} px apart, off the scale (${scale.join(', ')})`,
          })
      }
    }
  }

  // 3. No horizontal overflow: the page never scrolls sideways, nothing is cut without an ellipsis.
  if (rules.has('overflow')) {
    const page = document.scrollingElement
    if (page.scrollWidth > viewport.width + 0.5)
      problems.push({
        rule: 'overflow',
        where: 'page',
        detail: `page is ${page.scrollWidth} px wide in ${viewport.width}`,
      })
    for (const el of root.querySelectorAll('*')) {
      if (!seen(el)) continue
      const style = getComputedStyle(el)
      if (style.position === 'fixed' && el.getBoundingClientRect().width === 0) continue
      const box = el.getBoundingClientRect()
      const clip = clipOf(el)
      if (
        box.right > viewport.width + 0.5 &&
        clip.right > viewport.width &&
        within(box, clip) &&
        !el.closest('[data-glass-toast]')
      )
        problems.push({
          rule: 'overflow',
          where: describe(el),
          detail: `ends at ${r1(box.right)} px, past the viewport`,
        })
      if (style.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) {
        const ellipsis = style.textOverflow === 'ellipsis'
        const scroller = style.overflowX === 'auto' || style.overflowX === 'scroll'
        if (!ellipsis && !scroller && !inKit(el))
          problems.push({
            rule: 'overflow',
            where: describe(el),
            detail: `content is ${el.scrollWidth} px wide, cut at ${el.clientWidth} px`,
          })
        if (scroller && !el.matches('[data-audit-scroll-x]'))
          problems.push({
            rule: 'overflow',
            where: describe(el),
            detail: `scrolls sideways (${el.scrollWidth} in ${el.clientWidth})`,
          })
      }
      // Text that does not fit and does not wrap or truncate.
      if (
        style.whiteSpace === 'nowrap' &&
        style.overflowX === 'visible' &&
        el.scrollWidth > el.clientWidth + 1 &&
        el.children.length === 0
      )
        problems.push({ rule: 'overflow', where: describe(el), detail: 'text runs out of its box' })
    }
  }

  // 4. Every target is at least `minTarget` px each way.
  if (rules.has('targets')) {
    const selector =
      'a[href], button, input:not([type=hidden]), textarea, select, [role=button], [role=menuitem], [role=tab], [role=option], [role=switch], [role=slider]'
    for (const el of root.querySelectorAll(selector)) {
      if (!seen(el)) continue
      // A link inside a sentence is as tall as its line: WCAG 2.5.8 exempts inline targets.
      if (el.matches('[data-inline-link]')) continue
      // The kit's toast close is a 22 px badge on the toast's corner (vendored, not ours to
      // resize); the toast itself also swipes away and times out.
      if (el.closest('[data-glass-toast]') && el.getAttribute('aria-label') === 'Close') continue
      // A control hidden behind its own visible label (the kit's switch) is measured by its label.
      const box = el.getBoundingClientRect()
      const clip = clipOf(el)
      if (!within(box, clip)) continue
      // A small control inside a bigger label (a switch row) is hit through its label.
      const label = el.closest('label') ?? (el.id ? document.querySelector(`label[for="${el.id}"]`) : null)
      const hit = label ? label.getBoundingClientRect() : box
      const size = { width: Math.max(box.width, hit.width), height: Math.max(box.height, hit.height) }
      if (size.width < minTarget - 0.5 || size.height < minTarget - 0.5)
        problems.push({
          rule: 'targets',
          where: describe(el),
          detail: `${r1(box.width)} × ${r1(box.height)} px, under ${minTarget}`,
        })
    }
  }

  // 5. Icons beside text are centred on the text's line (optically, to the pixel).
  if (rules.has('icons')) {
    for (const svg of root.querySelectorAll('svg')) {
      const parent = svg.parentElement
      if (!parent || !seen(svg) || inKit(svg)) continue
      const holder = getComputedStyle(parent).display.includes('flex') ? parent : parent.parentElement
      if (!holder || !getComputedStyle(holder).display.includes('flex')) continue
      if (getComputedStyle(holder).flexDirection.startsWith('column')) continue
      const icon = svg.getBoundingClientRect()
      for (const node of holder.childNodes) {
        const text =
          node.nodeType === 3
            ? node
            : node.nodeType === 1 && !node.contains(svg) && node.children.length === 0
              ? node.firstChild
              : null
        if (text?.nodeType !== 3 || !text.textContent.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(text)
        const box = range.getBoundingClientRect()
        if (box.height === 0 || box.height > icon.height * 2.5) continue
        const delta = icon.top + icon.height / 2 - (box.top + box.height / 2)
        if (Math.abs(delta) > 1)
          problems.push({
            rule: 'icons',
            where: describe(holder),
            detail: `icon centre is ${r1(delta)} px off the text's centre`,
          })
      }
    }
  }

  // 6. Rows: a list row is 40 px; its highlight sits symmetric in its panel's gutter.
  if (rules.has('rows')) {
    for (const row of root.querySelectorAll('[data-row]')) {
      if (!seen(row)) continue
      const box = row.getBoundingClientRect()
      const expected = Number(row.getAttribute('data-row')) || 40
      if (Math.abs(box.height - expected) > 0.5)
        problems.push({
          rule: 'rows',
          where: describe(row),
          detail: `${r1(box.height)} px tall, rows are ${expected}`,
        })
      const panel = row.closest('[role=menu], [role=dialog], [data-panel]')
      if (!panel) continue
      const outer = panel.getBoundingClientRect()
      const left = box.left - outer.left
      const right = outer.right - box.right
      const clip = clipOf(row)
      if (box.left < clip.left - 0.5 || box.right > clip.right + 0.5)
        problems.push({ rule: 'rows', where: describe(row), detail: 'highlight is clipped by its scroller' })
      if (Math.abs(left - right) > 1 && !row.hasAttribute('data-row-indent'))
        problems.push({
          rule: 'rows',
          where: describe(row),
          detail: `highlight is ${r1(left)} px from the panel's left edge and ${r1(right)} px from its right`,
        })
    }
  }

  // 7. Touching: the pieces of a control's label (an icon, a word, a value) never run into each
  //    other. Side by side they are at least 4 px apart. Kit buttons are checked too: what is
  //    inside them is ours.
  if (rules.has('touching')) {
    const controls =
      'button, a[href], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=tab], [role=switch], [role=option]'
    for (const control of root.querySelectorAll(controls)) {
      if (!visible(control) || !seen(control)) continue
      const pieces = new Map()
      const walker = document.createTreeWalker(control, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.nodeType === 1) {
          if (node.tagName.toLowerCase() === 'svg' && seen(node) && visible(node))
            pieces.set(node, node.getBoundingClientRect())
          continue
        }
        if (!node.textContent.trim() || node.parentElement.closest('svg')) continue
        // A word the kit spells letter by letter is one piece: its letters' parent.
        const span = node.parentElement
        const letter =
          span.hasAttribute('data-glass-letter') || span.style.getPropertyValue('--glass-c') !== ''
        const owner = letter ? span.parentElement : span
        if (!owner || pieces.has(owner) || owner.closest('.sr-only') || !seen(owner)) continue
        const range = document.createRange()
        range.selectNodeContents(owner)
        let box = range.getBoundingClientRect()
        // Text cut with an ellipsis ends where its own box ends, not where the whole text would.
        if (getComputedStyle(owner).textOverflow === 'ellipsis') {
          const own = intersect(box, owner.getBoundingClientRect())
          box = { ...own, width: own.right - own.left, height: own.bottom - own.top }
        }
        if (box.width > 0 && box.height > 0) pieces.set(owner, box)
      }
      const list = [...pieces]
      // Words inside words are a sentence with its own spaces, not pieces laid side by side.
      if (list.some(([a]) => list.some(([b]) => a !== b && a.contains(b)))) continue
      for (let index = 1; index < list.length; index++) {
        const [first, a] = list[index - 1]
        const [second, b] = list[index]
        const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (overlap < Math.min(a.height, b.height) / 2) continue // on different lines
        const gap = b.left - a.right
        if (gap < -0.5 || gap >= 3.5) continue // overlapping on purpose, or apart
        const name = (el) => (el.tagName.toLowerCase() === 'svg' ? 'icon' : `"${el.textContent.trim()}"`)
        problems.push({
          rule: 'touching',
          where: describe(control),
          detail: `${name(first)} and ${name(second)} are ${r1(gap)} px apart, pieces of a label need 4`,
        })
      }
    }
  }

  // 8. Wrap: a one-line control (a button, a picker, an option, a menu item) keeps its label on
  //    one line. A name that comes from outside (a device, a person, a room) can be any length:
  //    it ends in an ellipsis, it does not wrap inside a capsule made for one line. Kit controls
  //    are checked too: what is inside them is ours.
  if (rules.has('wrap')) {
    for (const control of root.querySelectorAll('*')) {
      if (!interactive(control) || !visible(control) || !seen(control)) continue
      const box = control.getBoundingClientRect()
      const walker = document.createTreeWalker(control, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement
        if (!node.textContent.trim() || !parent || !seen(parent) || parent.closest('svg, .sr-only')) continue
        // A control inside a control answers for its own label.
        let owner = parent
        while (owner !== control && !interactive(owner)) owner = owner.parentElement
        if (owner !== control) continue
        const style = getComputedStyle(parent)
        const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.25
        // A tall control (a card that is a button) may hold a paragraph.
        if (box.height >= lineHeight * 2.5) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        const tops = [...range.getClientRects()]
          .filter((rect) => rect.width > 0.5)
          .map((rect) => rect.top)
          .sort((a, b) => a - b)
        const lines = tops.filter(
          (top, index) => index === 0 || top - tops[index - 1] > lineHeight / 2,
        ).length
        if (lines > 1)
          problems.push({
            rule: 'wrap',
            where: describe(control),
            detail: `"${node.textContent.trim().slice(0, 30)}" wraps onto ${lines} lines in a ${r1(box.height)} px control`,
          })
      }
    }
  }

  return problems
}

/** Where a panel's header text sits: its ink's centre line, for comparing columns. */
export function headerLines() {
  const centre = (el) => {
    if (!el) return null
    const range = document.createRange()
    range.selectNodeContents(el)
    const box = range.getBoundingClientRect()
    return box.height ? box.top + box.height / 2 : null
  }
  const rect = (el) => el?.getBoundingClientRect()
  const q = (selector) => document.querySelector(selector)
  return {
    sidebarTitle: centre(q('[data-panel=rooms] h1')),
    chatTitle: centre(q('[data-panel=chat] h2')),
    stageTitle: centre(q('[data-stage-header] h2 span.truncate')),
    dockFirst: (() => {
      const box = rect(q('nav[aria-label=Channels] li a, nav[aria-label=Channels] > button'))
      return box ? box.top + box.height / 2 : null
    })(),
    composer: (() => {
      const box = rect(q('[data-panel=chat] textarea, [data-panel=chat] [data-locked]'))
      return box ? box.top + box.height / 2 : null
    })(),
    controls: (() => {
      const box = rect(q('[data-stage-controls]'))
      return box ? box.top + box.height / 2 : null
    })(),
    dockLast: (() => {
      const box = rect(q('nav[aria-label=Channels] > button:last-child'))
      return box ? box.top + box.height / 2 : null
    })(),
    panelTops: [...document.querySelectorAll('[data-panel]')].map((el) =>
      Math.round(el.getBoundingClientRect().top),
    ),
    panelBottoms: [...document.querySelectorAll('[data-panel]')].map((el) =>
      Math.round(el.getBoundingClientRect().bottom),
    ),
  }
}

/** Every focusable control, for the focus-ring check (each is focused by keyboard in turn). */
export function focusRingProblem(el) {
  const style = getComputedStyle(el)
  let reach = 0
  if (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0)
    reach = Math.max(reach, parseFloat(style.outlineWidth) + Math.max(0, parseFloat(style.outlineOffset)))
  for (const match of style.boxShadow.matchAll(
    /(?:^|,)\s*(?:rgba?\([^)]*\)|#\w+)?\s*(-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px ([\d.]+)px(?! inset)/g,
  )) {
    if (/inset/.test(match[0])) continue
    reach = Math.max(reach, Number(match[4]))
  }
  const inset = /inset/.test(style.boxShadow) && /0px 0px 0px [1-9]/.test(style.boxShadow)
  if (reach === 0) return inset ? null : { none: true }
  const box = el.getBoundingClientRect()
  const ring = {
    left: box.left - reach,
    right: box.right + reach,
    top: box.top - reach,
    bottom: box.bottom + reach,
  }
  for (let node = el.parentElement; node && node !== document.documentElement; node = node.parentElement) {
    // Above a popup in the top layer nothing clips (see clipOf).
    if (node.matches(':popover-open, :modal')) break
    const s = getComputedStyle(node)
    if (s.overflowX === 'visible' && s.overflowY === 'visible') continue
    const rect = node.getBoundingClientRect()
    const inner = {
      left: rect.left + node.clientLeft,
      top: rect.top + node.clientTop,
      right: rect.left + node.clientLeft + node.clientWidth,
      bottom: rect.top + node.clientTop + node.clientHeight,
    }
    const cut = []
    if (s.overflowX !== 'visible' && ring.left < inner.left - 0.5) cut.push('left')
    if (s.overflowX !== 'visible' && ring.right > inner.right + 0.5) cut.push('right')
    // A scroller may cut a ring at its scrolling edge only when the element is scrolled partly out.
    const scrolls = node.scrollHeight > node.clientHeight + 1
    if (s.overflowY !== 'visible' && !scrolls && ring.top < inner.top - 0.5) cut.push('top')
    if (s.overflowY !== 'visible' && !scrolls && ring.bottom > inner.bottom + 0.5) cut.push('bottom')
    if (cut.length)
      return {
        cut: cut.join(', '),
        by:
          node.tagName.toLowerCase() +
          (node.getAttribute('aria-label') ? ` "${node.getAttribute('aria-label')}"` : ''),
      }
  }
  return null
}
