import axios from 'axios'
import { sendText, textOnlyMessage } from '#helper'

const tiktokRegex = /https?:\/\/(www\.|vt\.)?tiktok\.com\/[^\s]+/i

/**
 * @param {import('../types/plugin.js').HandlerParams} params
 */
async function handler({ sock, m, jid, text, q }) {

  if (!textOnlyMessage(m)) return

  const noCaption = text?.includes('-c')

  // bersihin flag
  const cleaned = text?.replace('-c', '').trim()

  // 1️⃣ cari dari text command
  let match = cleaned?.match(tiktokRegex)

  // 2️⃣ kalau ga ada, cari dari reply (q.text)
  if (!match && q?.text) {
    match = q.text.match(tiktokRegex)
  }

  if (!match) {
    return sendText(
      sock,
      jid,
      '❌ format:\ntt {url}\ntt {url} -c\natau reply url lalu ketik tt',
      m
    )
  }

  const url = match[0]

  try {
    await sock.sendMessage(jid, {
      react: { text: '🕓', key: m.key }
    })

    const res = await axios.get(
      `https://api.nexray.web.id/downloader/tiktok?url=${encodeURIComponent(url)}`
    )

    if (!res.data?.status || !res.data?.result) {
      await sock.sendMessage(jid, {
        react: { text: null, key: m.key }
      })
      return sendText(sock, jid, '❌ Gagal mengambil data TikTok', m)
    }

    const data = res.data.result

    const caption =
      `🎬 *${data.title}*\n\n` +
      `👤 Author: ${data.author?.nickname}\n` +
      `🌍 Region: ${data.region}\n` +
      `⏱ Duration: ${data.duration}\n\n` +
      `👁 Views: ${data.stats?.views}\n` +
      `❤️ Likes: ${data.stats?.likes}\n` +
      `💬 Comment: ${data.stats?.comment}\n` +
      `🔁 Share: ${data.stats?.share}\n\n` +
      `🔗 TikTok URL:\nhttps://www.tiktok.com/@${data.author?.fullname}/video/${data.id}`

    await sock.sendMessage(
      jid,
      {
        video: { url: data.data },
        ...(noCaption ? {} : { caption })
      },
      { quoted: m }
    )

    await sock.sendMessage(jid, {
      react: { text: '✅', key: m.key }
    })

  } catch (err) {
    console.error(err)
    await sendText(sock, jid, '❌ Gagal download TikTok', m)
    await sock.sendMessage(jid, {
      react: { text: '❌', key: m.key }
    })
  }
}

handler.pluginName = 'downloader tiktok'
handler.command = ['tt', 'tiktok']
handler.category = ['downloader']
handler.meta = {
  fileName: 'downloader-tiktok.js',
  version: '1.3.0',
  author: 'Kado',
  note: 'S'
}

export default handler