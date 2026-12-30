import { getFieldLabel } from './adminConfigModel.js'

// Several screens share one site.toml draft. Keep ownership of every top-level
// field here so editing a tab, opening a diagnostic and reviewing it agree.
export const adminSections = [
  { id: 'overview', title: '工作台' },
  {
    id: 'articles',
    title: '文章管理',
    description: '在列表中为文章设置封面。写作和正文编辑在 GitHub 中完成，提交后自动更新网站。'
  },
  {
    id: 'links',
    title: '友情链接',
    file: 'links',
    description: '添加朋友的网站，修改图标、介绍和标签。',
    extra: ['page'],
    keywords: '友链 网站 图标 头像'
  },
  { id: 'announcement', title: '站点公告', file: 'announcement', extra: ['variant', 'dismissible'] },
  { id: 'gallery', title: '图片库', keywords: '上传 替换 仓库图片 外部链接 Markdown' },
  {
    id: 'site',
    title: '基本信息',
    file: 'site',
    fields: ['title', 'subtitle', 'description', 'site_url', 'footer'],
    description: '设置站点的名称、简介、访问地址和页脚。'
  },
  { id: 'profile', title: '个人资料', file: 'profile', extra: ['display'], keywords: '头像 作者 社交链接' },
  { id: 'seo', title: '搜索与分享', file: 'site', fields: ['seo'], keywords: 'SEO 搜索引擎 图标' },
  {
    id: 'menus',
    title: '页面与菜单',
    file: 'site',
    fields: ['menus'],
    description: '管理页面、外部链接和导航顺序。'
  },
  { id: 'header', title: '顶部导航', file: 'site', fields: ['header'], keywords: '徽标 Logo 页眉 导航栏' },
  { id: 'theme', title: '主题', file: 'theme', extra: ['presets'] },
  {
    id: 'home',
    title: '首页文章',
    file: 'site',
    fields: ['home_articles', 'pagination'],
    keywords: '推荐 分页 置顶'
  },
  {
    id: 'layout',
    title: '布局与侧栏',
    file: 'site',
    fields: ['sidebar', 'page_layouts'],
    keywords: '侧边栏 组件 排版'
  },
  { id: 'reading', title: '阅读选项', file: 'site', fields: ['features'], keywords: '显示 侧边栏 分类 标签' },
  { id: 'font', title: '字体', file: 'font', extra: ['faces', 'preload'] },
  {
    id: 'cover',
    title: '文章封面',
    file: 'cover',
    description: '设置文章列表和正文的封面，以及未指定封面时使用的图片。',
    extra: ['seeded_format', 'seeded_width', 'seeded_height', 'image_proxy_url'],
    keywords: '单篇封面 更换封面 封面图片池 图源 壁纸 背景 图床'
  },
  {
    id: 'imageHosts',
    title: '图床',
    description: '管理上传接口、认证和返回值映射，迁移图床配置与图片记录。',
    keywords: '图片 上传 接口 图源'
  },
  { id: 'plugins', title: '扩展功能', description: '管理扩展设置和启用状态。' },
  {
    id: 'comment',
    title: '文章评论',
    file: 'comment',
    description: '让读者在文章下方留言和讨论。',
    keywords: 'giscus utterances',
    extra: ['giscus', 'utterances', 'not_ready_text']
  },
  {
    id: 'guestbook',
    title: '留言板',
    file: 'guestbook',
    description: '在独立页面收集读者留言，使用已配置的评论服务。'
  },
  { id: 'sponsor', title: '赞助', file: 'sponsor', description: '展示赞助入口、收款方式和赞助者名单。' },
  {
    id: 'analytics',
    title: '访问统计',
    file: 'analytics',
    description: '选择统计服务，了解读者访问了哪些页面。',
    extra: ['track_localhost']
  },
  {
    id: 'markdown',
    title: '文章排版',
    file: 'markdown',
    description: '设置文章中的提示框、流程图和数学公式。',
    keywords: 'Markdown 图表 公式'
  },
  {
    id: 'code_block',
    title: '代码块',
    file: 'code_block',
    description: '设置代码高亮、行号、复制按钮和长代码折叠。',
    extra: ['languages', 'copy_label', 'copied_label', 'expand_label', 'collapse_label']
  },
  { id: 'license', title: '许可协议', file: 'license', description: '指定文章默认的转载和使用许可。' },
  { id: 'history', title: '发布记录', description: '查看最近的站点更新和构建结果。' }
]

export const findSection = id => adminSections.find(section => section.id === id)

export const adminGroups = [
  {
    title: '内容',
    items: [
      { id: 'overview' },
      { id: 'articles' },
      { id: 'links' },
      { id: 'announcement' },
      { id: 'gallery' }
    ]
  },
  {
    title: '网站',
    items: [
      { id: 'site', title: '站点设置', tabs: ['site', 'profile', 'seo'] },
      { id: 'menus', title: '导航与页面', tabs: ['menus', 'header'] },
      { id: 'theme', title: '外观与布局', tabs: ['theme', 'home', 'layout', 'reading', 'font'] },
      { id: 'cover' },
      {
        id: 'plugins',
        tabs: [
          'plugins',
          'comment',
          'guestbook',
          'sponsor',
          'analytics',
          'markdown',
          'code_block',
          'license',
          'imageHosts'
        ]
      }
    ]
  },
  { title: '发布', items: [{ id: 'history' }] }
]

export const pluginIds = adminGroups
  .flatMap(group => group.items)
  .find(item => item.id === 'plugins')
  .tabs.slice(1)

export function resolveSection(file, path = '') {
  const keys = String(path || '')
    .replace(/\[(\d+)\]/gu, '.$1')
    .split('.')
  if (keys[0] === file) keys.shift()
  return adminSections.find(item => item.file === file && item.fields?.includes(keys[0]))?.id || file
}

// A single TOML file can back several screens. Restore only top-level keys owned by this one.
export function restoreSectionValues(section, original, draft) {
  const values = { ...draft }
  for (const key of new Set([...Object.keys(original), ...Object.keys(draft)])) {
    if (resolveSection(section.file, key) !== section.id) continue
    if (Object.hasOwn(original, key)) values[key] = original[key]
    else delete values[key]
  }
  return values
}

export function visibleSettings(section, model) {
  const keys = Object.keys(model)
  if (section.id === 'menus' || section.id === 'layout') return { common: [], advanced: [] }
  if (section.file === 'site') {
    const advanced =
      section.id === 'site' ? keys.filter(key => !adminSections.some(item => item.fields?.includes(key))) : []
    return { common: section.fields, advanced }
  }
  const advanced = section.extra || []
  const common = keys.filter(
    key => !advanced.includes(key) && !(section.id === 'links' && key === 'friend_links')
  )
  return { common, advanced }
}

export function describePath(path, file) {
  let parent = file
  return String(path || '')
    .split('.')
    .map(segment => {
      const [key, ...indices] = segment.split(/\[|\]/u).filter(Boolean)
      parent = parent ? parent + '.' + key : key
      const label = getFieldLabel(key, parent)
      return [label, ...indices.map(index => '第 ' + (Number(index) + 1) + ' 项')].join(' ')
    })
    .join(' / ')
}

export function deploymentStatus(run) {
  if (!run) return '暂无发布记录'
  if (run.status !== 'completed') return '正在发布'
  if (run.conclusion === 'success') return '发布成功'
  if (run.conclusion === 'failure' || run.conclusion === 'timed_out') return '发布失败'
  if (run.conclusion === 'cancelled') return run.supersededBy ? '已被后续发布取代' : '发布已取消'
  return '发布结束'
}

export function buildAdminNavigation(files) {
  const available = adminSections.filter(tab => !tab.file || files.some(file => file.key === tab.file))
  return adminGroups.map(group => ({
    ...group,
    items: group.items
      .map(item => {
        const tabs = (item.tabs || [item.id]).map(id => available.find(tab => tab.id === id)).filter(Boolean)
        return { id: item.id, title: item.title || findSection(item.id).title, tabs }
      })
      .filter(item => (item.id === 'plugins' ? item.tabs.length > 1 : item.tabs.length))
  }))
}

export function githubContentUrl(repository, action, path) {
  const { owner, repo, branch } = repository || {}
  if (!owner || !repo || !branch || !path) return ''
  const encode = value => String(value).split('/').filter(Boolean).map(encodeURIComponent).join('/')
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${action}/${encode(branch)}/${encode(path)}`
}

export function newArticleUrl(repository, date = new Date()) {
  const url = githubContentUrl(repository, 'new', 'blog/content/articles')
  if (!url) return ''
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0'))
    .join('-')
  const template = [
    '---',
    'title: 我的新文章',
    'description: ""',
    'date: ' + day,
    'category: 随笔',
    'tags: []',
    '---',
    '',
    '在这里开始写作。',
    ''
  ].join('\n')
  const params = new URLSearchParams({ filename: day + '-my-post.md', value: template })
  return url + '?' + params
}
