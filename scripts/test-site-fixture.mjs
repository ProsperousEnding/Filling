import { spawnSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { parse, stringify } from 'smol-toml'

const project = path.resolve(import.meta.dirname, '..')
const temp = await mkdtemp(path.join(os.tmpdir(), 'filling-test-'))
const [suite, ...args] = process.argv.slice(2)
const fixture = path.join(project, 'tests/fixtures/blog')
const blog = path.join(temp, 'blog')
const articles = path.join(blog, 'content/articles')

function run(...command) {
  const result = spawnSync('pnpm', command, {
    cwd: temp,
    stdio: 'inherit',
    env: {
      ...process.env,
      COVER_POOL_SEED: 'fixture',
      VITE_SITE_URL: 'https://filling.example.org',
      PLAYWRIGHT_USE_BUILD: '1',
      FILLING_TEST_ROOT: project
    }
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`pnpm ${command.join(' ')} failed`)
}

async function setup() {
  for (const name of [
    'package.json',
    'index.html',
    'src',
    'scripts',
    'worker/src',
    'tests/e2e',
    'vite.config.js',
    'vite.config.ssr.js',
    'playwright.config.js',
    'postcss.config.js',
    'tailwind.config.js',
    'public/themes',
    'public/icons'
  ]) {
    await cp(path.join(project, name), path.join(temp, name), { recursive: true })
  }
  await symlink(path.join(project, 'node_modules'), path.join(temp, 'node_modules'), 'junction')
  await mkdir(path.join(temp, 'docs'))
  await mkdir(path.join(temp, 'public/images'))
  await sharp({ create: { width: 640, height: 360, channels: 3, background: '#315c68' } })
    .webp()
    .toFile(path.join(temp, 'public/images/sample.webp'))
  await writeFile(
    path.join(temp, 'docs/image-provenance.csv'),
    'path,source_name,source_url,source_id,license_status,license_note,reviewed_at\n' +
      '/images/sample.webp,Fixture,,,original,,2026-01-01\n'
  )
}

async function configure(name, change) {
  const file = path.join(blog, 'config', name + '.toml')
  const config = parse(await readFile(file, 'utf8'))
  change(config)
  await writeFile(file, stringify(config))
}

async function checkSize(count) {
  console.log(`\nFixture with ${count} articles`)
  await rm(blog, { recursive: true, force: true })
  await cp(fixture, blog, { recursive: true })
  if (!count) await rm(articles, { recursive: true })
  for (let i = 5; i < count; i++) {
    await writeFile(
      path.join(articles, `sample-${i}.md`),
      `---\ntitle: 示例文章 ${i}\ndate: 2026-12-01\ncategory: 测试\ntags: [测试]\n---\n\n示例文章 ${i} 的内容。\n`
    )
  }
  if (count === 6) {
    await configure('site', config => {
      config.features.sidebar_visible = false
      config.pagination.page_size = 3
      config.routing = { articles: '/posts', articles_page: '/posts/p/:page', article: '/read/:id' }
      config.page_layouts = { home: { default: 'grid' }, articles: { default: 'list' } }
    })
    await configure('optional/guestbook', config => {
      config.enabled = false
    })
    await configure('cover', config => {
      config.enabled = false
    })
  }
  if (count === 12) {
    await configure('cover', config => {
      config.style_urls = config.source_urls
      config.source_urls = {}
      config.seeded_style = 'github'
      config.fixed = true
    })
  }
  run('build')
  run('test:site')
  run('test:bundle')
  if (count === 100) {
    await cp(
      path.join(project, 'tests/scale/pagination.spec.js'),
      path.join(temp, 'tests/e2e/pagination.spec.js')
    )
    run('exec', 'playwright', 'test', 'pagination.spec.js')
  }
}

try {
  await setup()
  if (suite === 'scale') {
    for (const count of [0, 5, 6, 12, 100]) await checkSize(count)
  } else {
    await cp(fixture, blog, { recursive: true })
    run('build')
    run('exec', 'playwright', 'test', ...args)
  }
} finally {
  await rm(temp, { recursive: true, force: true })
}
