import axios from 'axios'
import { sendText, textOnlyMessage } from '#helper'

/**
 * @param {import('../types/plugin.js').HandlerParams} params
 */
async function handler({ sock, m, jid, text }) {

  if (!textOnlyMessage(m)) return
  if (!text) {
    return sendText(sock, jid, '❌ format: ytpv {query}\ncontoh: ytpv semua lagu cinta terdengar sama', m)
  }

  try {
    await sock.sendMessage(jid, { react: { text: '🕓', key: m.key } })

    const res = await axios.get(
      `https://api.nexray.web.id/downloader/ytplayvid?q=${encodeURIComponent(text)}`
    )

    if (!res.data?.status || !res.data?.result) {
      await sock.sendMessage(jid, { react: { text: null, key: m.key } })
      return sendText(sock, jid, '❌ Video tidak ditemukan', m)
    }

    const data = res.data.result

    const caption =
      `🎬 *${data.title}*\n` +
      `📺 Channel: ${data.channel}\n` +
      `⏱ Durasi: ${data.duration}\n` +
      `👁 Views: ${data.views}\n\n` +
      `🔗 YouTube URL:\n${data.url}`

    await sock.sendMessage(jid, {
      video: { url: data.download_url },
      caption
    }, { quoted: m })

    await sock.sendMessage(jid, { react: { text: '✅', key: m.key } })

  } catch (err) {
    console.error(err)
    await sendText(sock, jid, '❌ Gagal mengambil video', m)
    await sock.sendMessage(jid, { react: { text: '❌', key: m.key } })
  }
}

handler.pluginName = 'ytplay-video'
handler.command = ['ytpv']
handler.category = ['main']
handler.meta = {
  fileName: 'main-ytpv.js',
  version: '1.0.0',
  author: 'Kado',
  note: 'YouTube Play Video via NexRay API'
}

export default handler