import axios from "axios"
import { sendText, textOnlyMessage, sendFancyMp3 } from "#helper"

/* ============================= */
/* extract youtube id            */
/* ============================= */
function extractVideoId(input) {
  if (!input) return null

  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input

  const match = input.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/)
  return match ? match[1] : null
}

/* ============================= */
/* flvto convert                 */
/* ============================= */
async function convert(videoId, format = "mp3") {
  const res = await fetch("https://ht.flvto.online/converter", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "origin": "https://ht.flvto.online"
    },
    body: JSON.stringify({
      id: videoId,
      fileType: format
    })
  })

  if (!res.ok) throw new Error("Convert gagal")
  return await res.json()
}

/* ============================= */
/* main handler                  */
/* ============================= */
async function handler({ sock, m, jid, text }) {

  if (!textOnlyMessage(m)) return
  if (!text) {
    return sendText(sock, jid,
      "❌ format:\n" +
      "ytp {judul lagu}\n" +
      "ytp {youtube url}",
      m
    )
  }

  try {
    await sock.sendMessage(jid, { react: { text: "🕓", key: m.key } })

    const isUrl = text.includes("youtube.com") || text.includes("youtu.be")

    /* ============================= */
    /* 1️⃣ QUERY MODE                */
    /* ============================= */
    if (!isUrl) {

      const search = await axios.get(
        `https://api.nexray.web.id/downloader/ytplay?q=${encodeURIComponent(text)}`
      )

      if (!search.data?.status) {
        return sendText(sock, jid, "❌ Tidak ditemukan", m)
      }

      const data = search.data.result

      await sendFancyMp3(
        sock,
        jid,
        { url: data.download_url },
        data.title,
        `${data.channel}: ${data.duration}`,
        data.thumbnail,
        false,
        m
      )

      await sock.sendMessage(jid, { react: { text: "✅", key: m.key } })
      return
    }

    /* ============================= */
    /* 2️⃣ URL MODE                  */
    /* ============================= */

    const videoId = extractVideoId(text)
    if (!videoId) {
      return sendText(sock, jid, "❌ URL tidak valid", m)
    }

    const mp3 = await convert(videoId, "mp3")
    const mp4 = await convert(videoId, "mp4")

    const thumbnail = `https://i.ytimg.com/vi/${videoId}/hq720.jpg`

    // kirim fancy mp3
    await sendFancyMp3(
      sock,
      jid,
      { url: mp3.link },
      mp3.title,
      "YouTube Audio",
      thumbnail,
      false,
      m
    )

    // kirim video biasa
    await sock.sendMessage(jid, {
      video: { url: mp4.link },
      caption:
        `🎬 *${mp3.title}*\n\n` +
        `🔗 https://youtube.com/watch?v=${videoId}`
    }, { quoted: m })

    await sock.sendMessage(jid, { react: { text: "✅", key: m.key } })

  } catch (err) {
    console.error(err)
    await sendText(sock, jid, "❌ Gagal proses ytp", m)
    await sock.sendMessage(jid, { react: { text: "❌", key: m.key } })
  }
}

handler.pluginName = "main-ytp"
handler.command = ["ytp"]
handler.category = ["main"]
handler.meta = {
  fileName: "main-ytp.js",
  version: "3.0.0",
  author: "Kado",
  note: "YTP Smart"
}

export default handler