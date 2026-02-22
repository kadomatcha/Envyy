import axios from 'axios'
import FormData from 'form-data'
import { delay } from 'baileys'
import { sendText, getBuff, react, botInfo } from '#helper'
import { uploaderVidey } from '../scrape/videy.js'

/**
 * @param {import('../../system/types/plugin.js').HandlerParams} params
 */
async function handler({ m, q, jid, sock }) {
  const target = q || m
  const msg = target.message

  const isVideo = msg?.videoMessage
  const isGif = msg?.videoMessage?.gifPlayback || false
  const isSticker = msg?.stickerMessage?.isAnimated || false // buat animated sticker

  // Khusus video aja, kalo bukan video return error
  if (!isVideo && !isGif && !isSticker) {
    return sendText(sock, jid, 
      '❌ *Khusus Video!*\n\n' +
      'Uploader ini cuma buat video:\n' +
      '• Video biasa (mp4, mov, etc)\n' +
      '• GIF/Video pendek\n' +
      '• Animated sticker\n' +
      'Reply video/animasi dengan command .videy', m
    )
  }

  try {
    await react(sock, m, '🎬')

    // Ambil buffer dari pesan
    const buffer = await getBuff(target)
    
    // Upload ke Videy via anabot API
    const url = await uploaderVidey(buffer)

    // Tipe video
    let videoType = '🎥 Video'
    if (isGif) videoType = '🎞️ GIF'
    else if (isSticker) videoType = '✨ Animated Sticker'

    await sock.relayMessage(
      jid,
      {
        interactiveMessage: {
          body: {
            text:
              `✅ *Video berhasil diupload!*\n\n` +
              `${videoType}\n` +
              `👤 Uploader: ${m.pushName}\n` +
              `🔗 Link: ${url}\n\n` +
              `_Link langsung ke videy.co_`
          },
          footer: { text: botInfo.sdn },
          nativeFlowMessage: {
            buttons: [
              {
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                  display_text: '📋 Salin Link Video',
                  copy_code: url
                })
              },
              {
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                  display_text: '🎬 Tonton Video',
                  url: url
                })
              }
            ]
          }
        }
      },
      {
        quoted: m,
        additionalNodes: [
          {
            tag: 'biz',
            attrs: {},
            content: [
              {
                tag: 'interactive',
                attrs: { type: 'native_flow', v: '1' },
                content: [
                  {
                    tag: 'native_flow',
                    attrs: { v: '9', name: 'cta_copy' }
                  }
                ]
              }
            ]
          }
        ]
      }
    )

    await delay(1500)
    await react(sock, m, '✅')
  } catch (e) {
    console.error('❌ Videy upload error:', e)
    await react(sock, m, '❌')
    
    // Error message yang lebih friendly
    let errorMsg = e.message
    if (errorMsg.includes('Need video')) {
      errorMsg = 'File harus berupa video (mp4, mov, etc) atau animated sticker!'
    }
    
    await sendText(sock, jid, `❌ Gagal upload video: ${errorMsg}`, m)
  }
}

handler.pluginName = 'Videy Uploader'
handler.description = 'Upload video/GIF/animated sticker ke Videy'
handler.command = ['upvidey']
handler.category = ['uploader']

handler.meta = {
  fileName: 'upload-videy.js',
  version: '1.0.0',
  author: 'Kado (modified)',
  note: 'Khusus'
}

export default handler