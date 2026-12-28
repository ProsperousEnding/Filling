import { readFile } from 'node:fs/promises'
import { parseImageProvenance } from '../worker/src/media/provenance.js'

export { validateImageProvenance, getImageProvenanceColumns } from '../worker/src/media/provenance.js'

export async function readImageProvenance(filePath) {
  return parseImageProvenance(await readFile(filePath, 'utf8'))
}
