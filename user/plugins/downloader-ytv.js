import fetch from 'node-fetch'
import { sendText, botInfo } from '#helper'

async function fetchJson(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`http ${res.status}`)
  return res.json()
}

async function ytmp4(ytUrl, resolusi = '480') {
  const api = `https://api.nexray.web.id/downloader/v1/ytmp4?url=${encodeURIComponent(
    ytUrl
  )}&resolusi=${encodeURIComponent(resolusi)}`
  const json = await fetchJson(api)
  if (!json?.status || !json?.result?.url) throw new Error('mp4_failed')
  return json.result
}

/**
 * @param {import('../../system/types/plugin.js').HandlerParams} params
 */
async function handler({ m, text, jid, sock }) {
  if (!text) {
    return sendText(sock, jid, 'contoh: ytv https://youtu.be/xxxx', m)
  }

  if (!/youtu\.?be/.test(text)) {
    return sendText(sock, jid, 'itu bukan link youtube yang valid.', m)
  }

  await sock.sendMessage(jid, { react: { text: '⏳', key: m.key } })

  try {
    const r = await ytmp4(text, '480')

    await sock.sendMessage(
      jid,
      {
        video: { url: r.url },
        mimetype: 'video/mp4',
        caption: `🎥 youtube video\n${r.quality ? `quality: ${r.quality}\n` : ''}${text}`
      },
      { quoted: m }
    )

  } catch {
    return sendText(sock, jid, 'gagal download video.', m)
  } finally {
    await sock.sendMessage(jid, { react: { text: null, key: m.key } })
  }
}

handler.pluginName = 'youtube video'
handler.description = 'download youtube video (mp4 480p)'
handler.command = ['ytv']
handler.category = ['downloader']
handler.meta = {
  fileName: 'downloader-ytv.js',
  version: '1.1',
  author: botInfo.an
}

export default handler