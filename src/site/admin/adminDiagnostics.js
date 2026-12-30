import { isCoverLibraryField } from './adminConfigModel.js'

const DIAGNOSTIC_MESSAGES = Object.freeze({
  'unknown-config-field': '无法识别这个配置项，请检查字段名或删除它。',
  'invalid-config-value': '当前值不在允许范围内，请重新选择。',
  'invalid-positive-integer': '这里需要填写大于 0 的整数。',
  'missing-required-config-field': '启用当前功能后必须填写这个字段。',
  'missing-theme-preset': '当前主题预设不存在，请选择已有预设或补充预设配置。',
  'missing-font-preset': '当前字体预设不存在，请选择内置预设或补充字体配置。',
  'missing-analytics-provider': '统计功能已开启，请选择一个统计服务。',
  'unknown-cover-style': '当前封面图源不存在，请选择已有图源。',
  'missing-fixed-cover-source': '请选择一个有图片的封面库，或关闭固定文章封面。',
  'invalid-sponsor-targets': '赞助展示位置格式无效，请重新选择展示页面。',
  'duplicate-menu-page-key': '页面标识重复，每个页面都需要唯一标识。',
  'missing-menu-page-key': '请填写页面标识。',
  'invalid-menu-page-key': '页面标识只能包含字母、数字、下划线和连字符。',
  'invalid-menu-page-path': '页面路径格式无效，请使用安全的站内路径。',
  'unknown-menu-page-component': '当前页面类型不受支持，请重新选择。',
  'unknown-menu-group': '菜单位置无效，请选择自动、一级菜单或更多菜单。',
  'invalid-menu-order': '菜单顺序需要填写大于 0 的整数。',
  'invalid-menu-link-key': '链接标识只能包含字母、数字、下划线和连字符。',
  'duplicate-menu-link-key': '链接标识已被使用，请换一个标识。',
  'missing-menu-link-label': '请填写链接名称。',
  'invalid-menu-link-target': '链接地址无效，请填写站内路径或 HTTP、邮箱、电话链接。',
  'duplicate-menu-page-path': '页面路径已被占用，请换一个路径。',
  'conflicting-menu-page-route': '页面路径与现有路由冲突，请换一个路径。',
  'too-many-primary-menu-pages': '一级菜单数量超过上限，请调整菜单位置或提高上限。',
  'missing-menu-page-file': '单篇内容页面需要选择 Markdown 文件或填写页面内容。',
  'missing-menu-page-folder': '内容列表页面需要选择目录或添加内容项。',
  'duplicate-menu-entry-key': '菜单入口标识重复，请使用唯一标识。',
  'unknown-menu-source': '菜单数据源未注册，请检查高级菜单配置。',
  'unknown-menu-renderer': '菜单展示方式未注册，请检查高级菜单配置。',
  'unknown-menu-page': '菜单引用了不存在或已停用的页面。',
  'unreferenced-visible-page': '有一个已显示页面没有加入当前菜单。',
  'invalid-sidebar-component-list': '侧边栏组件列表格式无效。',
  'unknown-sidebar-component': '侧边栏包含不受支持的组件。',
  'duplicate-sidebar-component': '同一个侧边栏组件被重复添加。',
  'unreachable-sidebar-menu': '已配置的侧边栏菜单没有对应的显示位置。',
  'missing-sidebar-menu': '侧边栏组件缺少对应的菜单配置。'
})

export function getDiagnosticFileKey(diagnostic, files, fallback) {
  const path = String(diagnostic?.path || '').trim()
  const exactFile = files.find(file => file.path === path)
  if (exactFile) return exactFile.key

  const namespace = path.split(/[.[\]]/u).find(Boolean) || ''
  if (['menus', 'sidebar', 'routing', 'page_layouts'].includes(namespace)) return 'site'
  return files.some(file => file.key === namespace) ? namespace : fallback
}

export function getDiagnosticTargetId(pathValue) {
  const path = String(pathValue || '').trim()
  if (path.startsWith('cover.article_covers.'))
    return 'admin-field-cover-' + encodeURIComponent(path.slice(6))
  if (isCoverLibraryField(path)) return 'admin-field-cover-seeded_style'
  const normalizedPath = path.startsWith('site.') ? path.slice(5) : path
  if (normalizedPath === 'menus' || normalizedPath.startsWith('menus.')) return 'admin-site-menus'
  if (normalizedPath === 'sidebar' || normalizedPath.startsWith('sidebar.')) return 'admin-site-sidebar'
  if (/^page_layouts\.\w+\.(?:wide_)?columns$/u.test(normalizedPath)) {
    return 'admin-field-site-' + normalizedPath.replaceAll('.', '-')
  }
  if (normalizedPath === 'page_layouts' || normalizedPath.startsWith('page_layouts.')) {
    return 'admin-site-page-layouts'
  }
  if (!path || path.startsWith('blog/config/')) return ''
  return `admin-field-${path.replace(/[^a-zA-Z0-9_-]+/gu, '-')}`
}

export function formatDiagnosticMessage(diagnostic) {
  return DIAGNOSTIC_MESSAGES[diagnostic?.code] || diagnostic?.message || '请检查这项配置。'
}
