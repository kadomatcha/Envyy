import fetch from 'node-fetch'
import { sendText, sendFancyMp3, botInfo } from '#helper'

async function fetchJson(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`http ${res.status}`)
  return res.json()
}

async function ytmp3(ytUrl) {
  const api = `https://api.nexray.web.id/downloader/v1/ytmp3?url=${encodeURIComponent(ytUrl)}`
  const json = await fetchJson(api)
  if (!json?.status || !json?.result?.url) throw new Error('mp3_failed')
  return json.result
}

/**
 * @param {import('../../system/types/plugin.js').HandlerParams} params
 */
async function handler({ m, text, jid, sock }) {
  if (!text) {
    return sendText(sock, jid, 'contoh: yta https://youtu.be/xxxx', m)
  }

  if (!/youtu\.?be/.test(text)) {
    return sendText(sock, jid, 'itu bukan link youtube yang valid.', m)
  }

  await sock.sendMessage(jid, { react: { text: '⏳', key: m.key } })

  try {
    const r = await ytmp3(text)

    const title = r.title || 'YouTube Audio'
    const quality = r.quality || 'unknown'
    const thumb = r.thumbnail || `https://i.ytimg.com/vi/${text.split('v=')[1]}/hqdefault.jpg`

    await sendFancyMp3(
      sock,
      jid,
      { url: r.url },           // audioInput
      title,                    // title
      `Quality: ${quality}`,    // body
      thumb,                    // thumbnail
      false,                    // renderSmallThumbnail
      m                         // replyTo
    )

  } catch (e) {
    return sendText(sock, jid, 'gagal download audio.', m)
  } finally {
    await sock.sendMessage(jid, { react: { text: null, key: m.key } })
  }
}

handler.pluginName = 'youtube audio'
handler.description = 'download youtube audio (mp3 fancy)'
handler.command = ['yta']
handler.category = ['downloader']
handler.meta = {
  fileName: 'downloader-yta.js',
  version: '1.2',
  author: botInfo.an
}

export default handler