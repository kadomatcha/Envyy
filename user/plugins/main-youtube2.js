import axios from "axios"
import { PassThrough } from "stream"
import ffmpeg from "fluent-ffmpeg"
import sqlite3 from "sqlite3"
import { open } from "sqlite"
import { sendText, textOnlyMessage } from "#helper"

/* ============================= */
/* db init                       */
/* ============================= */
const DB_PATH = "./main-play.db"

let dbPromise
async function getDb() {
  if (dbPromise) return dbPromise
  dbPromise = open({
    filename: DB_PATH,
    driver: sqlite3.Database
  })
  const db = await dbPromise
  await db.exec(`
    CREATE TABLE IF NOT EXISTS play_cache (
      q TEXT PRIMARY KEY,
      video_id TEXT,
      title TEXT,
      duration TEXT,
      view_count TEXT,
      thumb TEXT,
      updated_at INTEGER
    )
  `)
  return db
}

function normQuery(q) {
  return (q || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
}

/* ============================= */
/* cache helpers                 */
/* ============================= */
async function getCache(q) {
  const db = await getDb()
  return db.get("SELECT * FROM play_cache WHERE q = ?", [q])
}

async function setCache(q, data) {
  const db = await getDb()
  await db.run(
    `INSERT INTO play_cache (q, video_id, title, duration, view_count, thumb, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(q) DO UPDATE SET
       video_id=excluded.video_id,
       title=excluded.title,
       duration=excluded.duration,
       view_count=excluded.view_count,
       thumb=excluded.thumb,
       updated_at=excluded.updated_at`,
    [
      q,
      data.video_id,
      data.title,
      data.duration,
      data.view_count,
      data.thumb,
      Date.now()
    ]
  )
}

/* ============================= */
/* main handler                  */
/* ============================= */
async function handler({ sock, m, jid, text }) {
  if (!textOnlyMessage(m)) return
  if (!text) return sendText(sock, jid, "⚠ masukan judul lagu", m)

  try {
    await sock.sendMessage(jid, { react: { text: "🕓", key: m.key } })

    const q = normQuery(text)

    // 1) cek cache
    let cache = await getCache(q)

    let kei
    let videoId

    if (cache?.video_id) {
      videoId = cache.video_id
      kei = {
        id: videoId,
        title: cache.title || q,
        duration: cache.duration || "-",
        viewCount: cache.view_count || "-",
        thumbMedium: cache.thumb || `https://i.ytimg.com/vi/${videoId}/hq720.jpg`
      }
    } else {
      // 2) cari kalau belum ada
      kei = await search(text)
      videoId = kei.id

      await setCache(q, {
        video_id: videoId,
        title: kei.title,
        duration: kei.duration,
        view_count: String(kei.viewCount ?? ""),
        thumb: kei.thumbMedium
      })
    }

    // 3) convert mp3 (jangan simpan link, bisa expired)
    const go = await ytmp4is("https://youtu.be/" + videoId, "mp3")

    const buffer = await axios.get(go.download, { responseType: "arraybuffer" })

    const audio = await toVN(buffer.data)
    const waveform = await generateWaveform(audio)

    await sock.sendMessage(
      jid,
      {
        audio,
        waveform,
        mimetype: "audio/ogg; codecs=opus",
        ptt: true,
        contextInfo: {
          mentionedJid: [m.sender],
          forwardingScore: 1,
          isForwarded: true,
          externalAdReply: {
            title: kei.title,
            body: `duration: ${kei.duration} / view: ${kei.viewCount}`,
            mediaType: 1,
            thumbnailUrl: kei.thumbMedium,
            sourceUrl: "https://youtu.be/" + videoId,
            renderLargerThumbnail: true
          }
        }
      },
      { quoted: m }
    )

    await sock.sendMessage(jid, { react: { text: "✅", key: m.key } })
  } catch (e) {
    console.error(e)
    await sendText(sock, jid, "❌ gagal proses play2", m)
    await sock.sendMessage(jid, { react: { text: "❌", key: m.key } })
  }
}

/* ============================= */
/* keep your original functions  */
/* (toVN, generateWaveform,      */
/*  convertid, resolveid, search,*/
/*  ytmp4is)                     */
/* ============================= */

// --- toVN ---
async function toVN(inputBuffer) {
  return new Promise((resolve, reject) => {
    const inStream = new PassThrough()
    const outStream = new PassThrough()
    const chunks = []
    inStream.end(inputBuffer)

    ffmpeg(inStream)
      .noVideo()
      .audioCodec("libopus")
      .format("ogg")
      .audioBitrate("48k")
      .audioChannels(1)
      .audioFrequency(48000)
      .outputOptions([
        "-map_metadata", "-1",
        "-application", "voip",
        "-compression_level", "10",
        "-page_duration", "20000"
      ])
      .on("error", reject)
      .on("end", () => resolve(Buffer.concat(chunks)))
      .pipe(outStream, { end: true })

    outStream.on("data", c => chunks.push(c))
  })
}

// --- generateWaveform ---
async function generateWaveform(inputBuffer, bars = 64) {
  return new Promise((resolve, reject) => {
    const inputStream = new PassThrough()
    inputStream.end(inputBuffer)

    const chunks = []

    ffmpeg(inputStream)
      .audioChannels(1)
      .audioFrequency(16000)
      .format("s16le")
      .on("error", reject)
      .on("end", () => {
        const rawData = Buffer.concat(chunks)
        const samples = rawData.length / 2

        const amplitudes = []
        for (let i = 0; i < samples; i++) {
          amplitudes.push(Math.abs(rawData.readInt16LE(i * 2)) / 32768)
        }

        const blockSize = Math.floor(amplitudes.length / bars) || 1
        const avg = []
        for (let i = 0; i < bars; i++) {
          const block = amplitudes.slice(i * blockSize, (i + 1) * blockSize)
          avg.push(block.reduce((a, b) => a + b, 0) / (block.length || 1))
        }

        const max = Math.max(...avg) || 1
        const normalized = avg.map(v => Math.floor((v / max) * 100))
        resolve(Buffer.from(new Uint8Array(normalized)).toString("base64"))
      })
      .pipe()
      .on("data", c => chunks.push(c))
  })
}

// ======= ORIGINAL SEARCH / CONVERT FUNCTIONS (UTUH) =======
function convertid(url) {
  const regex =
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|embed|watch|shorts)\/|.*[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})(?:[&?]|$)/
  const match = url.match(regex)
  return match ? match[1] : null
}

async function resolveid(input) {
  const direct = convertid(input)
  if (direct) return direct

  const searchRes = await axios.get(
    `https://test.flvto.online/search/?q=${encodeURIComponent(input)}`
  )

  if (!searchRes.data.items || !searchRes.data.items.length)
    throw new Error("No results found")

  return searchRes.data.items[0].id
}

async function search(q) {
  if (!q) throw "Masukan Pengen Di Search"

  const searchRes = await axios.get(
    `https://test.flvto.online/search/?q=${encodeURIComponent(q)}`
  )

  if (!searchRes.data.items || !searchRes.data.items.length)
    throw new Error("No results found")

  return searchRes.data.items[0]
}

async function ytmp4is(input, format = "mp4") {
  const youtube_id = await resolveid(input)
  if (!youtube_id) throw new Error("Invalid yt url or query")

  const converter = await axios.post(
    "https://ht.flvto.online/converter",
    { id: youtube_id, fileType: format },
    { headers: { "Content-Type": "application/json" } }
  )

  const data = converter.data

  if (format === "mp3") {
    return {
      title: data.title,
      type: "mp3",
      filesize: data.filesize,
      duration: data.duration,
      download: data.link
    }
  }

  if (format === "mp4") {
    if (!Array.isArray(data.formats) || !data.formats.length) return null

    const sorted = data.formats.sort((a, b) => b.height - a.height)
    const selected = sorted.find(v => v.qualityLabel === "720p") || sorted[0]

    return {
      title: data.title,
      type: "mp4",
      quality: selected.qualityLabel,
      download: selected.url
    }
  }
}

/* ============================= */
/* plugin meta                   */
/* ============================= */
handler.pluginName = "main-youtube2"
handler.command = ["play2"]
handler.category = ["main"]
handler.meta = {
  fileName: "main-youtube2.js",
  version: "3.0.0",
  author: "Kado",
  note: "play2 cached"
}

export default handler