// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { companies } from './data/companies'
import { readUrl } from './url/urlState'

// jsdom has no layout and no modal dialogs. These cover only what the app calls.
window.scrollTo = () => {}
let systemIsDark = false
const systemListeners = new Set<() => void>()
window.matchMedia = ((query: string) => ({
  matches: query.includes('dark') && systemIsDark,
  addEventListener: (_: string, listener: () => void) => systemListeners.add(listener),
  removeEventListener: (_: string, listener: () => void) => systemListeners.delete(listener),
})) as unknown as typeof window.matchMedia
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false
}

/** Opens the app at an address, as a visitor following a link would. */
function open(search = '') {
  window.history.replaceState(null, '', `/${search}`)
  const user = userEvent.setup() // also installs a clipboard we can read
  render(<App />)
  return user
}

const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: /company name/i })
const rows = () => within(screen.getByRole('list', { name: 'Companies' })).getAllByRole('heading', { level: 3 })
const row = (i: number) => rows()[i]!.closest('li')!
const names = () => rows().map((heading) => heading.textContent)
const params = () => new URLSearchParams(window.location.search)
const panel = () => screen.queryByRole('dialog', { hidden: true })
const total = (count: string) => screen.getByRole('heading', { level: 2, name: count })
const clipboard = () => navigator.clipboard.readText()

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.localStorage.clear()
  systemIsDark = false
})

describe('Start view', () => {
  it('lists all 600 companies A to Z, 25 at a time, with sample searches', async () => {
    const user = open()
    total('All 600 companies')
    expect(rows()).toHaveLength(25)
    expect(names()).toEqual([...names()].sort((a, b) => a!.localeCompare(b!, 'en')))
    await user.click(screen.getByRole('button', { name: 'Show 25 more' }))
    expect(rows()).toHaveLength(50)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'Newest first')
    expect(rows()).toHaveLength(25)

    await user.click(screen.getByRole('button', { name: 'Everline Foods' }))
    expect(box().value).toBe('Everline Foods')
    expect(names()).toEqual(['Quillon Agro India Private Limited'])
  })

  it.each(['?q=', '?q=%20%20%20'])('treats %s as empty', (search) => {
    open(search)
    total('All 600 companies')
  })
})

describe('A row', () => {
  it('shows name, old name, CIN, state, date, capital and one status', () => {
    open('?q=U91543WB1991PTC100411')
    const text = row(0).textContent
    for (const part of [
      'Quillon Agro India Private Limited',
      'Formerly Everline Foods Pvt Ltd',
      'U91543WB1991PTC100411',
      'West Bengal',
      '4 Oct 1991',
      '₹4.74 Cr',
    ]) {
      expect(text).toContain(part)
    }
    expect(within(row(0)).getAllByText(/^(Active|Amalgamated|Strike Off|Under Liquidation)$/)).toHaveLength(1)
  })

  it('has no "Formerly" line for a company without an old name', () => {
    open('?q=U63241UP2023PTC100000')
    expect(row(0).textContent).not.toMatch(/Formerly|Matched/)
  })

  it('copies the CIN in one click, says so, and does not open the details', async () => {
    const user = open('?q=girnar+infra')
    const cin = /U\w{20}/.exec(row(0).textContent!)![0]
    await user.click(within(row(0)).getByRole('button', { name: `Copy CIN ${cin}` }))
    expect(await clipboard()).toBe(cin)
    expect(await within(row(0)).findByText('Copied')).toBeTruthy()
    expect(panel()).toBeNull()
  })

  it('says so when copying fails', async () => {
    const user = open('?q=100274')
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('blocked'))
    document.execCommand = vi.fn(() => false)
    await user.click(screen.getByRole('button', { name: /^Copy CIN/ }))
    expect(await screen.findByText('Could not copy')).toBeTruthy()
  })
})

describe('Match hints', () => {
  it('flags an old-name match on its row, without repeating the old name', () => {
    open('?q=Everline+Foods+Pvt+Ltd')
    expect(names()).toEqual(['Quillon Agro India Private Limited'])
    expect(row(0).textContent).toContain('Matched old name: Everline Foods Pvt Ltd')
    expect(row(0).textContent).not.toContain('Formerly')
  })

  it('explains a misspelling once, above the list', () => {
    open('?q=vasundhara+chemicals')
    expect(rows()).toHaveLength(5)
    expect(screen.getAllByText(/Similar spelling/)).toHaveLength(1)
    screen.getByText('No exact match. Similar spelling: “vasundhara” read as “Vasundhra”.')
  })

  it('adds nothing when the name plainly matches', () => {
    open('?q=girnar+infra')
    expect(rows()).toHaveLength(3)
    expect(screen.queryByText(/Similar spelling|Matched|No exact match/)).toBeNull()
  })

  it('points out a shared name, counting only the companies on show', () => {
    open('?q=manthan+logistics')
    screen.getByText(/^6 have this exact name/)
    cleanup()
    open('?q=manthan+logistics&state=Telangana')
    screen.getByText(/^Both have this exact name/)
  })
})

describe('Highlighting', () => {
  const marks = (i = 0) => [...row(i).querySelectorAll('mark')].map((mark) => mark.textContent)

  it('marks the typed words in the name and leaves the full name readable', () => {
    open('?q=infra+girnar')
    expect(marks()).toEqual(['Girnar', 'Infra'])
    screen.getAllByRole('link', { name: 'Girnar Infra Private Limited' })
  })

  it('marks an old name that matched, but not the words in front of it', () => {
    open('?q=everline+foods')
    expect(marks()).toEqual(['Everline Foods'])
    expect(row(0).querySelector('mark')!.parentElement!.textContent).toBe('Matched old name: Everline Foods Pvt Ltd')
    cleanup()
    open('?q=name') // a word in our own label, and in no company
    expect(document.querySelector('mark')).toBeNull()
  })

  it('marks an old name that shares a word, even when the current name is the match', () => {
    open('?q=nilgirica+electricals')
    expect(row(0).textContent).toContain('Formerly Nilgirica Foods Private Limited')
    expect(marks()).toEqual(['Nilgirica Electricals', 'Nilgirica'])
  })

  it('marks nothing for a guessed spelling, a state code, a CIN or the start view', () => {
    for (const search of ['?q=vasundhara', '?q=qiullon', '?q=U63241UP2023PTC100000', '']) {
      open(search)
      expect(document.querySelector('mark'), search).toBeNull()
      cleanup()
    }
    open('?q=manthan+logistics+KA')
    for (const mark of document.querySelectorAll('mark')) expect(mark.textContent).toBe('Manthan Logistics')
  })

  it('never turns a search into markup', () => {
    open('?q=%3Cb%3Egirnar%3C%2Fb%3E+%3Cimg+src%3Dx%3E')
    expect(document.querySelector('ol b, ol img')).toBeNull()
  })
})

describe('Filters, sorting and the address bar', () => {
  it('writes every choice to the address, and Clear all keeps the search', async () => {
    const user = open()
    expect(screen.queryByRole('button', { name: 'Clear all' })).toBeNull()

    await user.type(box(), 'manthan logistics')
    await waitFor(() => expect(params().get('q')).toBe('manthan logistics'))

    await user.click(screen.getByRole('button', { name: 'State: All states' }))
    await user.click(screen.getByRole('checkbox', { name: /Telangana/ }))
    await user.click(screen.getByRole('checkbox', { name: /Karnataka/ }))
    await user.click(screen.getByRole('button', { name: 'Status: All statuses' }))
    await user.click(screen.getByRole('checkbox', { name: /Active/ }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'Oldest first')

    expect(params().getAll('state')).toEqual(['Karnataka', 'Telangana'])
    expect(params().getAll('status')).toEqual(['Active'])
    expect(params().get('sort')).toBe('oldest')
    total('3 companies')
    expect(row(0).textContent).toContain('1994')

    await user.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(window.location.search).toBe('?q=manthan+logistics')
    total('7 companies')
  })

  it('opens a shared link exactly as it was sent', () => {
    open('?q=devgiri&state=Tamil+Nadu&state=Gujarat&status=Active&sort=capital-high')
    const expected = companies
      .filter((c) => [c.name, c.oldName ?? ''].some((name) => name.startsWith('Devgiri')))
      .filter((c) => ['Tamil Nadu', 'Gujarat'].includes(c.state) && c.status === 'Active')
      .sort((a, b) => b.capital - a.capital)
    expect(names()).toEqual(expected.map((company) => company.name))
    expect(box().value).toBe('devgiri')
    screen.getByRole('button', { name: 'State: 2 states' })
    screen.getByRole('button', { name: 'Status: Active' })
    expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe('capital-high')
  })

  it('copies a link to the current list', async () => {
    const user = open('?q=girnar&state=Kerala')
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await clipboard()).toBe(`${window.location.origin}/?q=girnar&state=Kerala`)
  })

  it('undoes a filter with Back', async () => {
    const user = open('?q=girnar')
    await user.click(screen.getByRole('button', { name: /^State/ }))
    await user.click(screen.getByRole('checkbox', { name: /Kerala/ }))
    expect(params().get('state')).toBe('Kerala')
    window.history.back()
    await screen.findByRole('button', { name: 'State: All states' })
  })

  it('keeps a search in history when something is opened before the address catches up', async () => {
    const user = open()
    await user.type(box(), 'girnar infra')
    await user.click(within(row(0)).getByRole('link', { name: /^Girnar/ }))
    window.history.back()
    await waitFor(() => expect(panel()).toBeNull())
    expect(box().value).toBe('girnar infra')
  })

  it('offers "Best match" only while there is a search', async () => {
    const user = open()
    expect(screen.queryByRole('option', { name: 'Best match' })).toBeNull()
    await user.type(box(), 'girnar')
    expect(screen.getByRole<HTMLOptionElement>('option', { name: 'Best match' }).selected).toBe(true)
  })
})

describe('More filters', () => {
  const openMore = (user: ReturnType<typeof open>) =>
    user.click(screen.getByRole('button', { name: /^More filters/ }))

  it('filters by type, years and capital, counts them, and writes them to the address', async () => {
    const user = open('?q=devgiri')
    await openMore(user)
    await user.click(screen.getByRole('checkbox', { name: /Private limited \(PTC\)/ }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'From' }), '2000')
    await user.selectOptions(screen.getByRole('combobox', { name: 'To' }), '2015')
    await user.click(screen.getByRole('checkbox', { name: /Over ₹2 Cr/ }))
    expect(window.location.search).toBe('?q=devgiri&type=PTC&from=2000&to=2015&capital=over-2cr')
    expect(screen.getByRole('button', { name: 'More filters 3 on' }).textContent).toContain('3')

    const expected = companies.filter(
      (c) =>
        [c.name, c.oldName ?? ''].some((name) => name.startsWith('Devgiri')) &&
        c.cin.includes('PTC') &&
        c.incorporated >= '2000' &&
        c.incorporated < '2016' &&
        c.capital > 20_000_000,
    )
    total(`${expected.length} companies`)
  })

  it('offers exactly the years in the file, and turns a backwards pick round', async () => {
    const user = open('?to=2005')
    await openMore(user)
    const from = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'From' })
    const to = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'To' })
    expect([from().options[0]!.text, from().options[39]!.text, from().options.length]).toEqual(['1985', '2024', 40])
    await user.selectOptions(from(), '2015')
    expect([from().value, to().value]).toEqual(['2005', '2015'])
    expect(window.location.search).toBe('?from=2005&to=2015')
  })

  it('removes them one at a time from the pills, or all at once', async () => {
    const user = open('?q=devgiri&type=PTC&from=2000&capital=over-2cr')
    await user.click(screen.getByRole('button', { name: 'Remove filter Incorporated 2000 or later' }))
    expect(window.location.search).toBe('?q=devgiri&type=PTC&capital=over-2cr')
    await user.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(window.location.search).toBe('?q=devgiri')
    screen.getByRole('button', { name: 'More filters' })
  })

  it('shows each one, once, when nothing matches', async () => {
    const user = open('?q=girnar+infra&state=Gujarat&type=PLC&from=2010&to=2015&capital=under-50l')
    for (const label of ['Gujarat', 'Public limited', 'Incorporated 2010 to 2015', 'Under ₹50 L']) {
      expect(screen.getAllByRole('button', { name: `Remove filter ${label}` })).toHaveLength(1)
    }
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(window.location.search).toBe('?q=girnar+infra')
  })
})

describe('State codes in the search', () => {
  const chip = () => screen.queryByRole('button', { name: /as text instead/ })

  it('says how a code was read, and one click undoes it', async () => {
    const user = open('?q=manthan+logistics+MH')
    expect(row(0).textContent).toContain('Maharashtra')
    expect(chip()!.textContent).toBe('“MH” read as Maharashtra')
    await user.click(chip()!)
    expect(chip()).toBeNull()
    expect(box().value).toBe('manthan logistics MH')
    expect(params().get('literal')).toBe('MH')
    expect(document.activeElement).toBe(box())
    screen.getByText(/Only “manthan” and “logistics” matched/)
  })

  it('stays undone while typing on, and starts afresh once the code is gone', async () => {
    const user = open('?q=manthan+MH&literal=MH')
    await user.type(box(), ' x')
    expect(chip()).toBeNull()
    await user.clear(box())
    await user.type(box(), 'manthan MH')
    expect(chip()).not.toBeNull()
  })

  it('shows no chip for a state written in full', () => {
    open('?q=manthan+logistics+telangana')
    expect(chip()).toBeNull()
  })
})

describe('Export CSV', () => {
  it('downloads every matching company in the order shown, not only the first 25', async () => {
    let file: Blob | undefined
    URL.createObjectURL = vi.fn((blob: Blob) => ((file = blob), 'blob:test'))
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const user = open('?state=Kerala&type=PTC&sort=capital-high')
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))

    expect(click).toHaveBeenCalledOnce()
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.readAsText(file!)
    })
    const lines = text.trimEnd().split('\r\n').slice(1)
    const expected = companies
      .filter((c) => c.state === 'Kerala' && c.cin.includes('PTC'))
      .sort((a, b) => b.capital - a.capital)
    expect(expected.length).toBeGreaterThan(25)
    expect(lines).toHaveLength(expected.length)
    expect(lines.map((line) => Number(line.split(',').at(-1)))).toEqual(expected.map((c) => c.capital))
    expect(lines.slice(0, 25).map((line) => line.split(',')[1])).toEqual(names())
  })

  it('is disabled when there is nothing to export', () => {
    open('?q=reliance+foods')
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Export CSV' }).disabled).toBe(true)
  })
})

describe('Theme', () => {
  const button = () => screen.getByRole('button', { name: 'Dark theme' })
  const shown = () => document.documentElement.dataset.theme
  const pressed = () => button().getAttribute('aria-pressed')

  it('follows the system on a first visit, and when the system changes', async () => {
    open()
    expect([shown(), pressed()]).toEqual(['light', 'false'])
    systemIsDark = true
    systemListeners.forEach((listener) => listener())
    await waitFor(() => expect([shown(), pressed()]).toEqual(['dark', 'true']))
    expect(window.localStorage.getItem('theme')).toBeNull()
  })

  it('remembers a choice, and then ignores the system', async () => {
    systemIsDark = true
    const user = open()
    await user.click(button())
    expect([shown(), pressed(), window.localStorage.getItem('theme')]).toEqual(['light', 'false', 'light'])
    cleanup()
    open()
    expect(shown()).toBe('light')
  })

  it('works from the keyboard, and when storage is blocked or holds nonsense', async () => {
    window.localStorage.setItem('theme', 'purple')
    const user = open()
    expect(shown()).toBe('light')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    button().focus()
    await user.keyboard(' ')
    expect([shown(), pressed()]).toEqual(['dark', 'true'])
  })
})

describe('Details', () => {
  it('opens from the row, shows everything, and closes with Escape', async () => {
    const user = open('?q=U16488TG1997PTC100685')
    await user.click(within(row(0)).getByRole('link', { name: 'Manthan Logistics Private Limited' }))
    expect(params().get('company')).toBe('U16488TG1997PTC100685')
    const text = panel()!.textContent
    for (const part of [
      'Formerly Harbourly Electricals Private Limited', 'U16488TG1997PTC100685', 'Active', 'Telangana',
      '23 Oct 1997', '₹4.29 Cr', '₹4,29,00,000', 'Private limited, unlisted',
    ]) {
      expect(text).toContain(part)
    }
    // jsdom does not turn Escape into the dialog's cancel event, as browsers do.
    panel()!.dispatchEvent(new Event('cancel', { cancelable: true }))
    await waitFor(() => expect(params().has('company')).toBe(false))
    expect(panel()).toBeNull()
  })

  it('opens from the keyboard', async () => {
    const user = open('?q=100274')
    within(row(0)).getByRole('link', { name: /Kaveriya/ }).focus()
    await user.keyboard('{Enter}')
    expect(panel()).not.toBeNull()
  })

  it('lists lookalikes with what sets them apart, and moves between them', async () => {
    const user = open('?company=U16488TG1997PTC100685')
    const list = within(panel()!).getByRole('list', { name: 'Easy to confuse with', hidden: true })
    const twin = within(list).getByText('U98736TG2000PTC157129').closest('button')!
    for (const part of ['Same name', 'Telangana', '5 Dec 2000', '₹3.28 Cr', 'Active']) {
      expect(twin.textContent).toContain(part)
    }
    await user.click(twin)
    expect(params().get('company')).toBe('U98736TG2000PTC157129')
    expect(panel()!.textContent).toContain('Formerly Harbourly Trading Pvt Ltd')
  })

  it('ignores a link to a company that does not exist', async () => {
    const user = open('?company=NOPE')
    expect(panel()).toBeNull()
    total('All 600 companies')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'Oldest first')
    expect(window.location.search).toBe('?sort=oldest')
  })
})

describe('Company names as links', () => {
  const link = (i = 0) => within(row(i)).getByRole<HTMLAnchorElement>('link')

  /** Clicks, and says whether the browser would go on to follow the link itself. */
  const click = (target: Element, init: MouseEventInit = {}, type = 'click') => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init })
    let followed = false
    const record = (e: Event) => {
      followed = !e.defaultPrevented
      e.preventDefault() // jsdom cannot open pages
    }
    window.addEventListener(event.type, record, { once: true })
    fireEvent(target, event)
    return followed
  }

  it('points at the same view with that company open', () => {
    const search = '?q=manthan+logistics+KA&state=Karnataka&status=Active&type=PTC&from=1990&to=2020&capital=under-50l&sort=oldest'
    open(search)
    const href = link().getAttribute('href')!
    expect(href).toBe(`${search}&company=U41667KA1994PTC104110`)
    expect(readUrl(href)).toEqual({ ...readUrl(search), company: 'U41667KA1994PTC104110' })
    cleanup()

    open(href)
    expect(panel()!.textContent).toContain('U41667KA1994PTC104110')
    expect(box().value).toBe('manthan logistics KA')
  })

  it('gives every row its own company, and follows the search as it changes', async () => {
    const user = open()
    for (let i = 0; i < 25; i++) {
      const cin = /U\w{20}/.exec(row(i).textContent!)![0]
      expect(link(i).getAttribute('href')).toBe(`?company=${cin}`)
    }
    await user.type(box(), 'girnar infra')
    expect(link().getAttribute('href')).toMatch(/^\?q=girnar\+infra&company=U/)
  })

  it('opens the panel on a plain click, without loading a page', () => {
    open('?q=girnar+infra')
    expect(click(link())).toBe(false)
    expect(panel()).not.toBeNull()
  })

  it.each([
    ['Ctrl-click', { ctrlKey: true }, 'click'],
    ['Cmd-click', { metaKey: true }, 'click'],
    ['Shift-click', { shiftKey: true }, 'click'],
    ['middle-click', { button: 1 }, 'auxclick'],
  ] as [string, MouseEventInit, string][])('leaves %s to the browser', (_, init, type) => {
    open('?q=girnar+infra')
    expect(click(link(), init, type)).toBe(true)
    // Also when the pointer is on a highlighted part of the name.
    expect(click(link().querySelector('mark')!, init, type)).toBe(true)
    expect(panel()).toBeNull()
    expect(window.location.search).toBe('?q=girnar+infra')
  })

  it('still opens from anywhere else on the row, but not with a modifier key', () => {
    open('?q=girnar+infra')
    const date = within(row(0)).getByText('22 Jun 2012')
    click(date, { ctrlKey: true })
    expect(panel()).toBeNull()
    click(date)
    expect(panel()).not.toBeNull()
  })
})

describe('Details and the Back button', () => {
  const openFirst = (user: ReturnType<typeof open>) =>
    user.click(within(row(0)).getByRole('link'))
  const closed = () =>
    waitFor(() => {
      expect(panel()).toBeNull()
      expect(params().has('company')).toBe(false)
    })
  const goBack = async () => {
    const moved = new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }))
    window.history.back()
    await moved
  }

  type Close = (user: ReturnType<typeof open>) => unknown
  const WAYS: [string, Close][] = [
    ['the X button', (user) => user.click(within(panel()!).getByRole('button', { name: 'Close details', hidden: true }))],
    ['the backdrop', (user) => user.click(panel()!)],
    // jsdom does not turn Escape into this event, as browsers do.
    ['Escape', () => panel()!.dispatchEvent(new Event('cancel', { cancelable: true }))],
  ]

  it.each(WAYS)('does not reopen on Back after closing with %s', async (_, close) => {
    const user = open('?q=girnar')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'Oldest first')
    await openFirst(user)
    await close(user)
    await closed()
    expect(window.location.search).toBe('?q=girnar&sort=oldest')

    await goBack() // undoes the sort, the last thing done before opening
    expect(window.location.search).toBe('?q=girnar')
    await waitFor(() => expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe('relevance'))
    expect(panel()).toBeNull()
  })

  it.each(WAYS)('closes a direct link with %s, leaving nothing to reopen', async (_, close) => {
    const user = open('?q=girnar&company=U16488TG1997PTC100685')
    expect(panel()!.textContent).toContain('Manthan Logistics Private Limited')
    const entries = window.history.length
    await close(user)
    await closed()
    expect(window.location.search).toBe('?q=girnar')
    expect(window.history.length).toBe(entries)
  })

  it('closes on Back, and opens again on Forward', async () => {
    const user = open('?q=girnar')
    await openFirst(user)
    await goBack()
    await closed()
    window.history.forward()
    await waitFor(() => expect(panel()).not.toBeNull())
    await goBack()
    await closed()
  })

  it('uses one history entry however many lookalikes are visited', async () => {
    const user = open('?q=manthan+logistics')
    await openFirst(user)
    const entries = window.history.length
    const other = () => within(within(panel()!).getByRole('list', { hidden: true })).getAllByRole('button', { hidden: true })[0]!
    await user.click(other())
    await user.click(other())
    expect(window.history.length).toBe(entries)
    await goBack()
    await closed()
    expect(window.location.search).toBe('?q=manthan+logistics')
  })

  it('goes back only once when closed twice in a hurry', async () => {
    const user = open('?q=girnar')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'Oldest first')
    await openFirst(user)
    const element = panel()!
    element.dispatchEvent(new Event('cancel', { cancelable: true }))
    element.dispatchEvent(new Event('cancel', { cancelable: true }))
    await closed()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(window.location.search).toBe('?q=girnar&sort=oldest')
  })
})

describe('Keyboard', () => {
  it('focuses the search with /, types / as text once inside, and clears with Escape', async () => {
    const user = open()
    await user.keyboard('/')
    expect(document.activeElement).toBe(box())
    expect(box().value).toBe('')
    await user.keyboard('m/s girnar')
    expect(box().value).toBe('m/s girnar')
    await user.keyboard('{Escape}')
    expect(box().value).toBe('')
  })

  it('closes a menu with Escape even when nothing in it has focus', async () => {
    const user = open()
    await user.click(screen.getByRole('button', { name: /^More filters/ }))
    // Clicking blank space does this, and Safari never focuses a clicked button at all.
    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('closes a filter list with Escape and returns focus to its button', async () => {
    const user = open()
    const trigger = screen.getByRole('button', { name: /^State/ })
    await user.click(trigger)
    await user.click(screen.getByRole('checkbox', { name: /Kerala/ }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
})

describe('7. Empty and odd states', () => {
  it('explains a search with no matches and offers ways on', async () => {
    const user = open('?q=reliance+foods&state=Kerala&status=Active')
    screen.getByRole('heading', { name: 'No company matches “reliance foods”' })
    screen.getByRole('button', { name: 'Remove filter Kerala' })
    screen.getByRole('button', { name: 'Remove filter Active' })
    await user.click(screen.getByRole('button', { name: 'bluepeakinfra' }))
    expect(window.location.search).toBe('?q=bluepeakinfra')
    expect(names()[0]).toBe('Bluepeak Infra Private Limited')
  })

  it('says when filters are what hides the matches, and clears them in one click', async () => {
    const user = open('?q=girnar+infra&state=Gujarat')
    screen.getByRole('heading', { name: 'No matches with these filters' })
    screen.getByText('3 companies appear without them.')
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(rows()).toHaveLength(3)
    expect(box().value).toBe('girnar infra')
  })

  it('cuts input over 150 characters, says so, and recovers', async () => {
    const user = open()
    await user.click(box())
    await user.paste('x'.repeat(400))
    expect(box().value).toHaveLength(150)
    screen.getByText(/Searches stop at 150 characters/)
    screen.getByRole('heading', { name: 'That’s too long to match a company' })
    await user.click(screen.getByRole('button', { name: 'vasundhara chemicals' }))
    expect(screen.queryByText(/Searches stop at/)).toBeNull()
    expect(rows()).toHaveLength(5)
  })

  it('drops the note when Back returns to a shorter search', async () => {
    const user = open('?q=girnar')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'Oldest first')
    await user.clear(box())
    await user.click(box())
    await user.paste('x'.repeat(400))
    screen.getByText(/Searches stop at/)
    window.history.back()
    await waitFor(() => expect(box().value).toBe('girnar'))
    expect(screen.queryByText(/Searches stop at/)).toBeNull()
  })

  it('accepts exactly 150 characters without a note', async () => {
    const user = open()
    await user.click(box())
    await user.paste('x'.repeat(150))
    expect(screen.queryByText(/Searches stop at/)).toBeNull()
  })

  it('shows the note for a link that was too long', () => {
    open(`?q=${'x'.repeat(400)}`)
    screen.getByText(/Searches stop at 150 characters/)
  })

  it('asks for letters or numbers when only symbols are typed', async () => {
    const user = open()
    await user.type(box(), '@@@ ###')
    screen.getByRole('heading', { name: 'Type a name or CIN to search' })
    // One in the search box, one in the message.
    await user.click(screen.getAllByRole('button', { name: 'Clear search' })[1]!)
    total('All 600 companies')
  })

  it('shows markup as plain text', () => {
    open('?q=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E')
    expect(document.querySelector('img')).toBeNull()
  })
})
