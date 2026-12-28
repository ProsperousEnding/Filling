import { spawnSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'

// Keep the deployment-specific database ID out of the static site and Git.
const id = process.env.MEDIA_DB_ID?.trim()
const command = process.argv[2]
if (!['check', 'migrate', 'deploy'].includes(command)) throw new Error('Expected check, migrate or deploy')
let config = 'worker/wrangler.jsonc'
if (id) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/iu.test(id)) throw new Error('Invalid MEDIA_DB_ID')
  const settings = JSON.parse(await readFile(config, 'utf8'))
  settings.d1_databases = [
    {
      binding: 'MEDIA_DB',
      database_id: id,
      database_name: process.env.MEDIA_DB_NAME || 'filling-media',
      migrations_dir: 'migrations'
    }
  ]
  config = 'worker/wrangler.media.jsonc'
  await writeFile(config, JSON.stringify(settings, null, 2) + '\n')
}
if (command === 'migrate' && !id) throw new Error('Set MEDIA_DB_ID to migrate the private image library.')
const args =
  command === 'migrate'
    ? ['d1', 'migrations', 'apply', 'MEDIA_DB', '--remote']
    : ['deploy', ...(command === 'check' ? ['--dry-run', '--outdir', 'dist-worker'] : [])]
const child = spawnSync('wrangler', [...args, '--config', config, ...process.argv.slice(3)], {
  stdio: 'inherit'
})
if (child.error) throw child.error
process.exitCode = child.status ?? 1
