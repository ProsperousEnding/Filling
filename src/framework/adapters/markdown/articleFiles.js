export default import.meta.glob(['/blog/content/articles/*.md', '/blog/content/articles/**/*.md'], {
  query: '?raw',
  import: 'default'
})
