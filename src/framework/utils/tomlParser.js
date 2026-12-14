import { parse } from 'smol-toml'

// smol-toml 1.9 returns null-prototype tables. Keep the framework's plain-object
// contract without converting TOML date instances or assigning inherited keys.
function normalizeTables(value) {
  if (Array.isArray(value)) return value.map(normalizeTables)
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === null) {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, normalizeTables(entry)]))
  }
  return value
}

export function parseToml(tomlString) {
  return normalizeTables(parse(String(tomlString ?? '')))
}
