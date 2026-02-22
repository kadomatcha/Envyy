import axios from 'axios'
import FormData from 'form-data'
import { delay } from 'baileys'
import { getBuff, sendText, react, botInfo } from '#helper'

// Mapping MIME types ke ekstensi
const mimeToExt = {
  // Gambar
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  
  // Video
  'video/mp4': 'mp4',
  'video/avi': 'avi',
  'video/mkv': 'mkv',
  'video/webm': 'webm',
  'video/3gpp': '3gp',
  
  // Audio
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/webm': 'webm',
  'audio/aac': 'aac',
  
  // Dokumen
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'text/plain': 'txt',
  'text/html': 'html',
  'text/css': 'css',
  'text/javascript': 'js',
  'application/javascript': 'js',
  'application/json': 'json',
  'text/xml': 'xml',
  'application/xml': 'xml',
  'text/markdown': 'md',
  'text/csv': 'csv',
  
  // Arsip
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/x-rar-compressed': 'rar',
  'application/x-7z-compressed': '7z',
  'application/gzip': 'gz',
  'application/x-tar': 'tar',
  
  // Lainnya
  'application/epub+zip': 'epub',
  'application/x-iso9660-image': 'iso',
  'application/x-msdownload': 'exe',
  'application/x-apk': 'apk',
  'application/vnd.android.package-archive': 'apk',
  'application/octet-stream': 'bin'
}

// Ekstensi default per tipe media WhatsApp
const waTypeToExt = {
  imageMessage: 'jpg',
  videoMessage: 'mp4',
  audioMessage: 'mp3',
  stickerMessage: 'webp',
  documentMessage: 'pdf' // default untuk dokumen
}

/**
 * Mendapatkan ekstensi file dari berbagai sumber
 * @param {Object} msg - Pesan WhatsApp
 * @returns {string} - Ekstensi file
 */
const getFileExtension = (msg) => {
  // Coba dari mimetype jika ada
  const mimetype = msg?.imageMessage?.mimetype || 
                    msg?.videoMessage?.mimetype || 
                    msg?.audioMessage?.mimetype || 
                    msg?.documentMessage?.mimetype ||
                    msg?.stickerMessage?.mimetype
  
  if (mimetype && mimeToExt[mimetype]) {
    return mimeToExt[mimetype]
  }
  
  // Cek dari nama file untuk dokumen
  if (msg?.documentMessage?.fileName) {
    const fileName = msg.documentMessage.fileName
    const ext = fileName.split('.').pop().toLowerCase()
    if (ext) return ext
  }
  
  // Fallback ke tipe pesan WhatsApp
  for (const [type, ext] of Object.entries(waTypeToExt)) {
    if (msg[type]) return ext
  }
  
  return 'bin' // default fallback
}

/**
 * Mendapatkan nama file yang sesuai
 * @param {Object} msg - Pesan WhatsApp
 * @param {string} ext - Ekstensi file
 * @returns {string} - Nama file
 */
const getFileName = (msg, ext) => {
  // Prioritaskan nama file dari dokumen
  if (msg?.documentMessage?.fileName) {
    return msg.documentMessage.fileName
  }
  
  // Buat nama file generik dengan timestamp
  const timestamp = Date.now()
  return `tmpfiles_${timestamp}.${ext}`
}

/**
 * Upload buffer ke tmpfiles.org
 * @param {Buffer} buffer
 * @param {string} filename
 */
const tmpfilesUpload = async (buffer, filename) => {
  const origin = 'https://tmpfiles.org'

  // ambil cookie + token
  const r1 = await axios.get(origin)
  const cookie = r1.headers['set-cookie']?.map(v => v.split(';')[0]).join('; ') || ''
  const token = r1.data.match(/token" value="(.+?)"/)?.[1]
  if (!token) throw new Error('Gagal mendapatkan token tmpfiles')

  // form data
  const form = new FormData()
  form.append('file', buffer, filename)
  form.append('_token', token)
  form.append('upload', 'Upload')

  const r2 = await axios.post(origin, form, {
    headers: { ...form.getHeaders(), cookie }
  })

  const html = r2.data
  const filenameRes = html.match(/Filename(?:.+?)<td>(.+?)<\/td>/s)?.[1] || filename
  const size = html.match(/Size(?:.+?)<td>(.+?)<\/td>/s)?.[1] || 'unknown'
  const url = html.match(/URL(?:.+?)href="(.+?)"/s)?.[1]
  const expiresAt = html.match(/Expires at(?:.+?)<td>(.+?)<\/td>/s)?.[1] || 'unknown'

  if (!url) throw new Error('Gagal mendapatkan URL download tmpfiles')
  return { filename: filenameRes, size, expiresAt, url }
}

/**
 * Handler plugin tmpfiles
 */
async function handler({ m, q, jid, sock }) {
  const target = q || m
  const msg = target.message

  // Cek apakah ada media (termasuk dokumen)
  const hasMedia = msg?.imageMessage || 
                   msg?.videoMessage || 
                   msg?.audioMessage ||
                   msg?.stickerMessage || 
                   msg?.documentMessage

  if (!hasMedia) {
    return sendText(
      sock, 
      jid, 
      '❌ Reply media (image/video/audio/sticker/document) dulu', 
      m
    )
  }

  try {
    await react(sock, m, '🕒')

    // Dapatkan ekstensi dan nama file
    const ext = getFileExtension(msg)
    const filename = getFileName(msg, ext)
    
    // Ambil buffer media
    const buffer = await getBuff(target)
    
    // Upload ke tmpfiles
    const result = await tmpfilesUpload(buffer, filename)

    // Tentukan tipe file untuk display
    let fileType = '📄 Document'
    if (msg?.imageMessage) fileType = '🖼️ Image'
    else if (msg?.videoMessage) fileType = '🎥 Video'
    else if (msg?.audioMessage) fileType = '🎵 Audio'
    else if (msg?.stickerMessage) fileType = '🏷️ Sticker'
    else if (msg?.documentMessage) fileType = '📄 Document'

    // Kirim interactive message + tombol copy / url
    await sock.relayMessage(
      jid,
      {
        interactiveMessage: {
          body: { text:
            `✅ *Upload tmpfiles berhasil!*\n\n` +
            `${fileType}\n` +
            `📄 Nama: ${result.filename}\n` +
            `📦 Ukuran: ${result.size}\n` +
            `⏳ Expire: ${result.expiresAt}\n` +
            `🔗 Link: ${result.url}\n\n` +
            `📌 *File didukung:*\n` +
            `• Gambar: jpg, png, gif, webp\n` +
            `• Video: mp4, avi, mkv, webm, 3gp\n` +
            `• Audio: mp3, ogg, wav, aac, webm\n` +
            `• Dokumen: pdf, doc, docx, xls, xlsx, ppt, pptx, txt, html, css, js, json, xml, md, csv\n` +
            `• Arsip: zip, rar, 7z, tar, gz\n` +
            `• Lainnya: epub, iso, exe, apk`
          },
          footer: { text: botInfo.sdn },
          nativeFlowMessage: {
            buttons: [
              {
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                  display_text: '📋 Salin link',
                  copy_code: result.url
                })
              },
              {
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                  display_text: '🔗 Lihat/Download',
                  url: result.url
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
                  { tag: 'native_flow', attrs: { v: '9', name: 'cta_copy' } }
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
    console.error('Error tmpfiles upload:', e)
    await react(sock, m, '❌')
    await sendText(sock, jid, `❌ Gagal upload: ${e.message}`, m)
  }
}

handler.pluginName = 'tmpfiles upload'
handler.description = 'Upload berbagai jenis file ke tmpfiles.org (support image, video, audio, sticker, document, archive, dll)'
handler.command = ['tmpfiles']
handler.category = ['uploader']
handler.meta = {
  fileName: 'upload-tmpfiles.js',
  version: '2.0.0',
  author: 'Ky',
  note: 'Support semua jenis file: gambar, video, audio, sticker, dokumen (pdf/doc/xls/ppt/txt/html/js/css/json/xml), arsip (zip/rar/7z), dan lainnya'
}

export default handler