import frontMatter from 'front-matter'
import MarkdownIt from 'markdown-it'
import { parse } from 'smol-toml'
import { resolveCoverSources } from '../../../src/framework/utils/coverSources.js'
import { imagePath, walkImageValues } from '../../../src/site/admin/mediaPaths.js'
import { invalid } from './uploads.js'

const markdown = new MarkdownIt({ html: true })
export const isArticle = path => /^blog\/content\/.+\.md$/iu.test(path)
export const isConfig = path => /^blog\/config\/.+\.toml$/iu.test(path)
export const coverPath = 'blog/config/cover.toml'

function scanArticle(content, visit) {
  const { attributes, body } = frontMatter(content)
  walkImageValues(attributes, visit)
  function inspect(tokens) {
    for (const token of tokens) {
      if (token.type === 'image') visit(token.attrGet('src'), '正文图片')
      if (token.type === 'link_open') visit(token.attrGet('href'), '正文链接')
      if (token.type.startsWith('html_')) {
        const html = token.content.replace(/<!--[\s\S]*?-->/gu, '')
        walkImageValues(html, visit, 'HTML')
        for (const match of html.matchAll(/srcset\s*=\s*["']([^"']+)["']/giu)) {
          for (const part of match[1].split(',')) visit(part.trim().split(/\s/u)[0], 'srcset')
        }
        for (const match of html.matchAll(/(?:src|href|poster)\s*=\s*(["'])(.*?)\1/giu)) {
          visit(match[2], 'HTML')
        }
      }
      if (token.children) inspect(token.children)
    }
  }
  inspect(markdown.parse(body, {}))
}

// A pool membership can be changed together with a repository deletion.
// Other references are reported as blockers, including explicit article covers.
export function references(texts, targets, origins, external = false) {
  const targetMap = new Map(Array.from(targets, path => [external ? path : path.normalize('NFC'), path]))
  const blocked = []
  const pools = []
  const seen = new Set()
  let site
  try {
    site = parse(texts.get('blog/config/site.toml') || '').site_url
  } catch {
    invalid('站点配置无法解析，无法检查引用。')
  }
  for (const [file, text] of texts) {
    let activeTable
    function visit(value, field) {
      if (typeof value !== 'string') return
      const path = targetMap.get(external ? value.trim() : imagePath(value, site, origins))
      if (!path) return
      const key = JSON.stringify([file, field, path])
      if (seen.has(key)) return
      seen.add(key)
      const pool = activeTable && field.startsWith(activeTable + '.') && /^[^.]+\.[^.]+\.\d+$/u.test(field)
      const group = pool ? pools : blocked
      group.push({ file, field, path })
    }
    try {
      if (isArticle(file)) scanArticle(text, visit)
      if (isConfig(file)) {
        const config = parse(text)
        if (file === coverPath) activeTable = resolveCoverSources(config).field
        walkImageValues(config, visit)
      }
    } catch {
      invalid('无法检查引用，请先修复 ' + file)
    }
  }
  return { blocked, pools }
}
