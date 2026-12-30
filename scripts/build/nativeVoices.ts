/**
 * The voices of the 3D table's opponents for an app that ships them all: Opus at
 * 24 kbit/s instead of the website's MP3s at 48, half the size. Made while the app
 * is built, from the packs in src/table3d/speech/packs, so a voice made again
 * needs nothing done here. Used by vite.config.ts and unit-tested.
 *
 * The format of a pack is at the top of src/table3d/speech/pack.ts. Each clip stays
 * a complete little file of its own, with its text and its length.
 */
import { execFile } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

export type Encode = (clip: Uint8Array) => Promise<Uint8Array>

const HEAD = 8
const run = promisify(execFile)

const isOgg = (clip: Uint8Array) => String.fromCharCode(...clip.subarray(0, 4)) === 'OggS'

export async function reencodePack(pack: Uint8Array, encode: Encode): Promise<Uint8Array> {
  const view = new DataView(pack.buffer, pack.byteOffset, pack.byteLength)
  if (String.fromCharCode(...pack.subarray(0, 4)) !== 'VOX1') throw new Error('not a voice pack')
  const start = HEAD + view.getUint32(4, true)
  const head = JSON.parse(new TextDecoder().decode(pack.subarray(HEAD, start))) as { lines: Record<string, [number, number, number]> }
  const entries = Object.entries(head.lines)
  const clips: Uint8Array[] = []
  const waiting = [...entries.entries()]
  // One ffmpeg for each clip, a few at a time
  await Promise.all(Array.from({ length: Math.min(6, availableParallelism()) }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [n, [text, [offset, length]]] = next
      clips[n] = await encode(pack.subarray(start + offset, start + offset + length))
      if (!isOgg(clips[n])) throw new Error(`"${text}" did not become Opus`)
    }
  }))
  let offset = 0
  const lines = Object.fromEntries(entries.map(([text, [, , seconds]], n) => {
    const at = offset
    offset += clips[n].length
    return [text, [at, clips[n].length, seconds]]
  }))
  const json = new TextEncoder().encode(JSON.stringify({ ...head, lines }))
  const length = new Uint8Array(4)
  new DataView(length.buffer).setUint32(0, json.length, true)
  return new Uint8Array(Buffer.concat([pack.subarray(0, 4), length, json, ...clips]))
}

/** Turns every voice pack of a built bundle into Opus, in place. Needs ffmpeg with libopus. */
export async function voicesToOpus(assets: string): Promise<{ packs: number; before: number; after: number }> {
  const files = readdirSync(assets).filter((file) => file.endsWith('.voice'))
  const temp = mkdtempSync(path.join(tmpdir(), 'opus-'))
  const sum = { packs: files.length, before: 0, after: 0 }
  let made = 0
  const encode: Encode = async (clip) => {
    const file = path.join(temp, String(made++))
    writeFileSync(`${file}.mp3`, clip)
    await run('ffmpeg', [
      '-v', 'error', '-y', '-threads', '1', '-i', `${file}.mp3`, '-map_metadata', '-1', '-fflags', '+bitexact',
      '-ac', '1', '-c:a', 'libopus', '-b:a', '24k', `${file}.opus`,
    ])
    return new Uint8Array(readFileSync(`${file}.opus`))
  }
  try {
    for (const file of files) {
      const mp3s = new Uint8Array(readFileSync(path.join(assets, file)))
      const pack = await reencodePack(mp3s, encode)
      writeFileSync(path.join(assets, file), pack)
      sum.before += mp3s.length
      sum.after += pack.length
    }
  } catch (err) {
    throw new Error(`voices in Opus (this takes ffmpeg with libopus): ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
  return sum
}
