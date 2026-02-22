import fetch from 'node-fetch'
import { textOnlyMessage, botInfo, sendFancyText, sendText } from '#helper'

/**
 * @param {import('../types/plugin.js').HandlerParams} params
 */
async function handler({ sock, jid, m, text }) {
  if (!textOnlyMessage(m) || !text) {
    return sendText(sock,jid,"judul?",m)
  }

  try {
    const res = await fetch(
      `https://api.nexray.web.id/search/lyrics?q=${encodeURIComponent(text)}`
    )
    const json = await res.json()

    if (!json.status || !json.result?.lyrics?.plain_lyrics) {
      return sendText(sock,jid,"not Found",m)
}

    const data = json.result
    const lyricsData = data.lyrics

    const caption =
`🎵 *${data.title}*
👤 Artist: ${data.artist}
💿 Album: ${lyricsData.album_name}
⏱ Duration: ${lyricsData.duration}s
🔗 Spotify: ${data.url}

${lyricsData.plain_lyrics}`

    await sendFancyText(sock, jid, {
      thumbnailUrlOrBuffer: data.thumbnail,
      renderLargerThumbnail: true,
      title: data.title,
      body: data.artist,
      text: caption,
      replyTo: m
    })

  } catch (e) {
    await sendFancyText(sock, jid, {
      title: 'Error',
      body: 'NexRay API',
      text: `error: ${e.message}`,
      replyTo: m
    })
  }
}

handler.pluginName = 'lyrics search'
handler.command = ['lyrics']
handler.category = ['search']
handler.description = 'menampilkan lirik lagu dari judul (NexRay API)'
handler.meta = {
  fileName: 'search-lyrics.js',
  version: '2.0.0',
  author: botInfo.an,
  note: 'NexRay lyrics API'
}

export default handler