import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { products } from './catalog/products.generated'

const clientRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

const INCOMPLETE_LINK_MESSAGE =
  'Este link está incompleto ou o vendedor não existe.'
const SELLERS_URL = '/catalog/sellers.json'
const TOP_BAR_LOGO_ALT = 'Achavio'

function watchTitle(): string {
  const product = products[0]
  if (!product) throw new Error('catalog fixture has no watch')
  return product.title
}

function watchSlug(): string {
  const product = products[0]
  if (!product) throw new Error('catalog fixture has no watch')
  return product.slug
}

function installFetchSpy() {
  const fetchMock = vi.fn(async () => new Response('not found', { status: 404 }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function didRequestSellers(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.some((call) => String(call[0]).includes(SELLERS_URL))
}

async function renderApp(path: string) {
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })))
  window.history.replaceState({}, '', path)
  vi.resetModules()
  const fetchMock = installFetchSpy()
  const { AppRoot } = await import('./main')
  render(<AppRoot />)
  return fetchMock
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('entrada da aplicação sem vendedor (SV-02, SV-03, SV-04, SV-05, SV-11)', () => {
  it('carrega main.tsx a partir do index.html como módulo do Vite', () => {
    const html = readFileSync(join(clientRoot, 'index.html'), 'utf-8')
    expect(html).toMatch(
      /<script[^>]+type="module"[^>]+src="\/src\/main\.tsx"/,
    )
    expect(html).toMatch(
      /<link[^>]+rel="icon"[^>]+href="\/icons\/favicon\.png"[^>]+type="image\/png"/,
    )
  })

  it('abre / com a vitrine e sem buscar sellers.json (SV-05)', async () => {
    const fetchMock = await renderApp('/')
    expect(await screen.findByText(watchTitle(), { exact: false })).toBeDefined()
    expect(screen.getByTestId('top-bar').querySelector('img')?.getAttribute('alt')).toBe(
      TOP_BAR_LOGO_ALT,
    )
    expect(screen.getByTestId('top-bar').textContent).not.toContain('Alexandre')
    expect(screen.queryByText(INCOMPLETE_LINK_MESSAGE)).toBeNull()
    expect(didRequestSellers(fetchMock)).toBe(false)
  })

  it('mostra em /?seller=alexandre o mesmo catálogo de / (SV-02, SV-04)', async () => {
    await renderApp('/')
    expect(await screen.findByText(watchTitle(), { exact: false })).toBeDefined()
    const catalogAtRoot = document.body.textContent

    cleanup()
    const fetchMock = await renderApp('/?seller=alexandre')
    expect(await screen.findByText(watchTitle(), { exact: false })).toBeDefined()
    expect(document.body.textContent).toBe(catalogAtRoot)
    expect(screen.queryByText(INCOMPLETE_LINK_MESSAGE)).toBeNull()
    expect(didRequestSellers(fetchMock)).toBe(false)
  })

  it('trata /?seller=ninguem como a vitrine normal (SV-03, SV-04)', async () => {
    await renderApp('/')
    expect(await screen.findByText(watchTitle(), { exact: false })).toBeDefined()
    const catalogAtRoot = document.body.textContent

    cleanup()
    const fetchMock = await renderApp('/?seller=ninguem')
    expect(await screen.findByText(watchTitle(), { exact: false })).toBeDefined()
    expect(document.body.textContent).toBe(catalogAtRoot)
    expect(screen.queryByText(INCOMPLETE_LINK_MESSAGE)).toBeNull()
    expect(didRequestSellers(fetchMock)).toBe(false)
  })

  it('mostra o mesmo relógio em /product/{slug}?seller=alexandre (SV-11)', async () => {
    const slug = watchSlug()
    await renderApp(`/product/${slug}`)
    expect(await screen.findByRole('heading', { name: watchTitle() }, { timeout: 2000 })).toBeDefined()
    const watchAtPath = document.body.textContent

    cleanup()
    const fetchMock = await renderApp(`/product/${slug}?seller=alexandre`)
    expect(await screen.findByRole('heading', { name: watchTitle() }, { timeout: 2000 })).toBeDefined()
    expect(document.body.textContent).toBe(watchAtPath)
    expect(screen.queryByText(INCOMPLETE_LINK_MESSAGE)).toBeNull()
    expect(screen.getByRole('link', { name: 'Voltar' }).getAttribute('href')).toBe('/')
    expect(didRequestSellers(fetchMock)).toBe(false)
  })

  it('não mostra o botão de tema e permanece no claro em /?seller=alexandre', async () => {
    localStorage.setItem('theme:v1', 'dark')
    await renderApp('/?seller=alexandre')
    expect(await screen.findByText(watchTitle(), { exact: false })).toBeDefined()
    expect(screen.queryByRole('button', { name: /Usar tema/ })).toBeNull()
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
})

describe('arranque PWA (PWA-19, PWA-20, PWA-21)', () => {
  it('captura o convite ao carregar main.tsx, fora do AppRoot', async () => {
    const installListener = vi.fn(() => () => {})
    vi.doMock('./pwa/install-prompt', () => ({
      installInstallPromptListener: installListener,
    }))
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })))
    vi.resetModules()
    await import('./main')
    expect(installListener).toHaveBeenCalledOnce()
    vi.doUnmock('./pwa/install-prompt')
  })

  it('registra /sw.js quando navigator.serviceWorker existe', async () => {
    const register = vi.fn(() => Promise.resolve({} as ServiceWorkerRegistration))
    vi.stubGlobal('navigator', {
      ...navigator,
      serviceWorker: { register },
    })
    vi.doMock('./pwa/install-prompt', () => ({
      installInstallPromptListener: vi.fn(() => () => {}),
    }))
    vi.resetModules()
    await import('./main')
    expect(register).toHaveBeenCalledWith('/sw.js')
    vi.doUnmock('./pwa/install-prompt')
  })

  it('mantém a vitrine se o registro do service worker rejeita', async () => {
    const register = vi.fn(() => Promise.reject(new Error('sw failed')))
    vi.stubGlobal('navigator', {
      ...navigator,
      serviceWorker: { register },
    })
    const fetchMock = await renderApp('/')
    await expect(register).toHaveBeenCalledWith('/sw.js')
    expect(await screen.findByText(watchTitle(), { exact: false })).toBeDefined()
    expect(didRequestSellers(fetchMock)).toBe(false)
  })

  it('mantém a vitrine se o registro do service worker lança', async () => {
    const register = vi.fn(() => {
      throw new Error('sw threw')
    })
    vi.stubGlobal('navigator', {
      ...navigator,
      serviceWorker: { register },
    })
    const fetchMock = await renderApp('/')
    expect(register).toHaveBeenCalledWith('/sw.js')
    expect(await screen.findByText(watchTitle(), { exact: false })).toBeDefined()
    expect(didRequestSellers(fetchMock)).toBe(false)
  })
})
