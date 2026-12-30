const { after } = require('node:test')
const { tmpdir } = require('node:os')
const { mkdtempSync, rmSync } = require('node:fs')
const { join, basename } = require('node:path')

let folder
after(() => {
  if (folder) rmSync(folder, {recursive:true, force:true, maxRetries:3})
})
module.exports = function visualPath(name) {
  if (!folder) folder = mkdtempSync(join(tmpdir(), 'limiar-visual-'))
  const leaf = basename(name).replace(/[^a-zA-Z0-9_.-]/g, '_')
  return join(folder, leaf.endsWith('.png') ? leaf : leaf+'.png')
}
