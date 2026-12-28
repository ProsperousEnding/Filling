import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const contentPath =
  /^(?:blog\/content\/.+\.md|blog\/config\/.+\.toml|public\/(?:icons|images)\/.+\.(?:avif|gif|ico|jpe?g|png|svg|webp)|docs\/image-provenance\.csv)$/u

export function onlyContent(files) {
  return files.length > 0 && files.every(file => contentPath.test(file))
}

// A cancelled push may contain dependency changes. Compare the complete trees
// against the most recent successful Pages deployment, never push.before.
export async function skipAudit(
  env,
  request = fetch,
  git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
) {
  if (env.GITHUB_EVENT_NAME !== 'push' || env.GITHUB_REF !== 'refs/heads/' + env.DEFAULT_BRANCH) return false
  const root = `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/deployments`
  async function get(url) {
    const response = await request(url, { headers: { Authorization: 'Bearer ' + env.GH_TOKEN } })
    if (!response.ok) throw new Error('Deployment history unavailable')
    return response.json()
  }
  try {
    const deployments = await get(root + '?environment=github-pages&per_page=20')
    for (const deployment of deployments) {
      const [status] = await get(`${root}/${deployment.id}/statuses?per_page=1`)
      if (status?.state !== 'success') continue
      const { sha } = deployment
      if (![sha, env.GITHUB_SHA].every(value => /^[a-f0-9]{40}$/u.test(value))) return false
      git('merge-base', '--is-ancestor', sha, env.GITHUB_SHA)
      const diff = git('diff', '--name-only', '--no-renames', '-z', sha, env.GITHUB_SHA, '--')
      return onlyContent(diff.split('\0').filter(Boolean))
    }
  } catch {
    console.warn('Cannot establish the last deployed tree. Running both audits.')
  }
  return false
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`skip=${await skipAudit(process.env)}`)
}
