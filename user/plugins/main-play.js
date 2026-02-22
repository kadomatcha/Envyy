import fetch from "node-fetch"
import axios from "axios"
import { open } from "sqlite"
import sqlite3 from "sqlite3"
import { textOnlyMessage, sendText, react, botInfo } from "#helper"

const DB_PATH = "./main-play.db"
const TTL_Q2ID_MS = 7 * 24 * 60 * 60 * 1000
const TTL_AUDIO_MS = 2 * 60 * 60 * 1000

const q2idMap = new Map()
const idMap = new Map()
const pendingById = new Map()

let dbPromise
let booted = false

function vString(v, name = "param") {
  if (typeof v !== "string" || !v.trim()) throw new Error(`${name} must be string`)
  return true
}

async function sendFunMp3(sock, jid, opts = {}) {
  vString(jid, "param jid")

  const {
    audioUrlOrBuffer,
    thumbnailUrlOrBuffer = `https://i.ytimg.com/vi/00000000000/hq720.jpg`,
    renderLargerThumbnail = true,
    title = "title",
    body = "subtitle",
    ptt = false,
    mimetype = "audio/mpeg",
    replyTo = null,
    mentionedJid = [],
    sourceUrl = ""
  } = opts

  if (!audioUrlOrBuffer) throw new Error("audioUrlOrBuffer wajib ada")

  let audioContent = {}
  if (Buffer.isBuffer(audioUrlOrBuffer)) {
    audioContent = { audio: audioUrlOrBuffer }
  } else if (typeof audioUrlOrBuffer === "string") {
    audioContent = { audio: { url: audioUrlOrBuffer } }
  } else if (typeof audioUrlOrBuffer === "object" && audioUrlOrBuffer.url) {
    audioContent = { audio: { url: audioUrlOrBuffer.url } }
  } else {
    throw new Error("audioUrlOrBuffer harus Buffer | string | {url}")
  }

  let thumbnailContent = {}
  if (Buffer.isBuffer(thumbnailUrlOrBuffer)) {
    thumbnailContent = { thumbnail: thumbnailUrlOrBuffer }
  } else {
    thumbnailContent = { thumbnailUrl: thumbnailUrlOrBuffer }
  }

  let externalAdReply = {
    title,
    body,
    mediaType: 1,
    renderLargerThumbnail
  }

  if (sourceUrl) externalAdReply.sourceUrl = sourceUrl
  externalAdReply = Object.assign(externalAdReply, thumbnailContent)

  return await sock.sendMessage(
    jid,
    {
      ...audioContent,
      mimetype,
      ptt,
      contextInfo: {
        mentionedJid,
        externalAdReply
      }
    },
    { quoted: replyTo }
  )
}

function normQuery(q) {
  return (q || "").toLowerCase().trim().replace(/\s+/g, " ")
}

function fresh(ts, ttl) {
  if (!ts) return false
  return Date.now() - ts < ttl
}

function extractVideoId(input) {
  if (!input) return null
  const s = input.trim()
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s
  const m = s.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/)
  return m ? m[1] : null
}

async function getDb() {
  if (dbPromise) return dbPromise
  dbPromise = open({ filename: DB_PATH, driver: sqlite3.Database })
  const db = await dbPromise

  await db.exec(`
    CREATE TABLE IF NOT EXISTS yt_q2id (
      q TEXT PRIMARY KEY,
      video_id TEXT,
      updated_at INTEGER
    );
  `)

  await db.exec(`
    CREATE TABLE IF NOT EXISTS yt_id_cache (
      video_id TEXT PRIMARY KEY,
      title TEXT,
      channel TEXT,
      thumbnail TEXT,
      duration TEXT,
      views TEXT,
      audio_url TEXT,
      updated_at INTEGER
    );
  `)

  return db
}

async function bootstrapCache() {
  if (booted) return
  const db = await getDb()

  const qRows = await db.all(`SELECT q, video_id, updated_at FROM yt_q2id`)
  for (const r of qRows) q2idMap.set(r.q, r)

  const idRows = await db.all(`SELECT video_id, title, channel, thumbnail, duration, views, audio_url, updated_at FROM yt_id_cache`)
  for (const r of idRows) idMap.set(r.video_id, r)

  booted = true
}

async function saveQ2id(q, videoId) {
  const db = await getDb()
  const row = { q, video_id: videoId, updated_at: Date.now() }

  await db.run(
    `INSERT INTO yt_q2id (q, video_id, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(q) DO UPDATE SET
       video_id=excluded.video_id,
       updated_at=excluded.updated_at`,
    [row.q, row.video_id, row.updated_at]
  )

  q2idMap.set(q, row)
  return row
}

async function saveIdCache(videoId, patch = {}) {
  const db = await getDb()
  const prev = idMap.get(videoId) || {}

  const row = {
    video_id: videoId,
    title: patch.title ?? prev.title ?? null,
    channel: patch.channel ?? prev.channel ?? null,
    thumbnail: patch.thumbnail ?? prev.thumbnail ?? `https://i.ytimg.com/vi/${videoId}/hq720.jpg`,
    duration: patch.duration ?? prev.duration ?? null,
    views: patch.views ?? prev.views ?? null,
    audio_url: patch.audio_url ?? prev.audio_url ?? null,
    updated_at: Date.now()
  }

  await db.run(
    `INSERT INTO yt_id_cache (video_id, title, channel, thumbnail, duration, views, audio_url, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(video_id) DO UPDATE SET
       title=excluded.title,
       channel=excluded.channel,
       thumbnail=excluded.thumbnail,
       duration=excluded.duration,
       views=excluded.views,
       audio_url=excluded.audio_url,
       updated_at=excluded.updated_at`,
    [row.video_id, row.title, row.channel, row.thumbnail, row.duration, row.views, row.audio_url, row.updated_at]
  )

  idMap.set(videoId, row)
  return row
}

async function youtubeSearch(query) {
  if (typeof query !== "string" || !query.length) throw new Error("invalid query")

  const headers = {
    "accept-encoding": "gzip, deflate, br, zstd",
    "content-type": "application/json"
  }

  const body = JSON.stringify({
    context: {
      client: {
        hl: "id",
        gl: "ID",
        clientName: "WEB",
        clientVersion: "2.20250701.09.00"
      }
    },
    params: "EgIQAQ%3D%3D",
    query
  })

  const res = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", {
    method: "POST",
    headers,
    body
  })

  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)

  const json = await res.json()

  const contents =
    json?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents?.[0]
      ?.itemSectionRenderer?.contents

  const result = (contents || [])
    .filter(v => v?.videoRenderer?.lengthText?.simpleText)
    .map(v => {
      const vr = v.videoRenderer
      const videoId = vr.videoId
      return {
        videoId,
        title: vr?.title?.runs?.[0]?.text || null,
        channel: vr?.ownerText?.runs?.[0]?.text || null,
        thumbnail: vr?.thumbnail?.thumbnails?.[1]?.url || vr?.thumbnail?.thumbnails?.[0]?.url || null,
        duration: vr?.lengthText?.simpleText || null,
        views: vr?.shortViewCountText?.simpleText || null
      }
    })

  if (!result.length) throw new Error(`tidak bisa menemukan video dari keyword ${query}`)
  return result
}

async function ytdlMp3(videoId) {
  const ytUrl = `https://youtu.be/${videoId}`

  const endpoints = [
    `https://api.nexray.web.id/downloader/v1/ytmp3?url=${encodeURIComponent(ytUrl)}`,
    `https://api.nexray.web.id/downloader/ytmp3?url=${encodeURIComponent(ytUrl)}`
  ]

  let lastErr = null

  for (const url of endpoints) {
    try {
      const res = await fetch(url)
      const json = await res.json()
      if (!json?.status || !json?.result) throw new Error("bad response")

      const r = json.result
      const audioUrl = r.url || r.link || r.download_url || r.download
      if (!audioUrl) throw new Error("no audio url")

      return {
        audioUrl,
        title: r.title || null,
        channel: r.author || r.channel || null,
        thumbnail: r.thumbnail || null,
        duration: typeof r.duration === "number" ? String(r.duration) : (r.duration || null),
        quality: r.quality || null
      }
    } catch (e) {
      lastErr = e
    }
  }

  throw lastErr || new Error("ytdl gagal")
}

async function handler({ sock, m, jid, text }) {
  if (!textOnlyMessage(m)) return
  if (!text) return sendText(sock, jid, "format.\nplay2 {judul}\nplay2 {yt url}\nplay2 {videoId}", m)

  await react(sock, m, "🕛")

  try {
    await bootstrapCache()

    const raw = text.trim()
    let videoId = extractVideoId(raw)
    let meta = null

    if (!videoId) {
      const q = normQuery(raw)
      const qCached = q2idMap.get(q)

      if (qCached?.video_id && fresh(qCached.updated_at, TTL_Q2ID_MS)) {
        videoId = qCached.video_id
      } else {
        const list = await youtubeSearch(raw)
        meta = list[0]
        videoId = meta.videoId
        await saveQ2id(q, videoId)
      }

      if (!meta) {
        meta = {
          videoId,
          title: null,
          channel: null,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hq720.jpg`,
          duration: null,
          views: null
        }
      }
    } else {
      meta = {
        videoId,
        title: null,
        channel: null,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hq720.jpg`,
        duration: null,
        views: null
      }
    }

    const cached = idMap.get(videoId)
    if (cached?.audio_url && fresh(cached.updated_at, TTL_AUDIO_MS)) {
      await sendFunMp3(sock, jid, {
        audioUrlOrBuffer: cached.audio_url,
        title: cached.title || meta.title || "youtube audio",
        body: cached.channel || meta.channel || botInfo.sdn,
        thumbnailUrlOrBuffer: cached.thumbnail || meta.thumbnail,
        sourceUrl: `https://youtube.com/watch?v=${videoId}`,
        replyTo: m
      })
      await react(sock, m, "✅")
      return
    }

    if (!pendingById.has(videoId)) {
      pendingById.set(
        videoId,
        (async () => {
          const dl = await ytdlMp3(videoId)

          const row = await saveIdCache(videoId, {
            title: meta.title || dl.title || null,
            channel: meta.channel || dl.channel || null,
            thumbnail: meta.thumbnail || dl.thumbnail || `https://i.ytimg.com/vi/${videoId}/hq720.jpg`,
            duration: meta.duration || dl.duration || null,
            views: meta.views || null,
            audio_url: dl.audioUrl
          })

          return row
        })().finally(() => pendingById.delete(videoId))
      )
    }

    const row = await pendingById.get(videoId)

    await sendFunMp3(sock, jid, {
      audioUrlOrBuffer: row.audio_url,
      title: row.title || "youtube audio",
      body: row.channel || botInfo.sdn,
      thumbnailUrlOrBuffer: row.thumbnail || `https://i.ytimg.com/vi/${videoId}/hq720.jpg`,
      sourceUrl: `https://youtube.com/watch?v=${videoId}`,
      replyTo: m
    })

    await react(sock, m, "✅")
  } catch (e) {
    await sendText(sock, jid, `error: ${e.message}`, m)
    await react(sock, m, "❌")
  }
}

handler.pluginName = "main-play"
handler.command = ["play"]
handler.category = ["main"]
handler.meta = {
  fileName: "main-play.js",
  version: "1.0.1",
  author: "Kado",
  note: "yts"
}

export default handler