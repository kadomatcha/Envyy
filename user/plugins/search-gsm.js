import axios from 'axios'
import { load } from 'cheerio'
import CryptoJS from 'crypto-js'
import { sendText, textOnlyMessage, botInfo } from '#helper'

class GsmScraper {
  constructor() {
    this.base_url = 'https://m.gsmarena.com'
    this.headers = {
      'User-Agent':
        'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Mobile Safari/537.36',
      Referer: 'https://m.gsmarena.com/',
    }
  }

  decrypt(data, key, iv) {
    try {
      const decrypted = CryptoJS.AES.decrypt(
        { ciphertext: CryptoJS.enc.Base64.parse(data) },
        key,
        { iv: iv, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }
      )
      return decrypted.toString(CryptoJS.enc.Utf8) || null
    } catch (e) {
      return null
    }
  }

  clean_text(text) {
    if (typeof text !== 'string') return ''
    return text.replace(/\s+/g, ' ').trim()
  }

  async search({ query }) {
    try {
      const res = await axios.get(
        `${this.base_url}/resl.php3?sSearch=${encodeURIComponent(query)}`,
        { headers: this.headers }
      )

      const $ = load(res.data)
      let found_key, found_iv, found_data

      $('script').each((i, el) => {
        const s = $(el).html() || ''
        if (s.includes('DATA') && s.includes('KEY') && s.includes('IV')) {
          found_key = s.match(/const KEY\s*=\s*"([^"]+)"/)?.[1]
          found_iv = s.match(/const IV\s*=\s*"([^"]+)"/)?.[1]
          found_data = s.match(/const DATA\s*=\s*"([^"]+)"/)?.[1]
          return false
        }
      })

      if (!found_key || !found_iv || !found_data) return []

      const decrypted_html = this.decrypt(
        found_data,
        CryptoJS.enc.Base64.parse(found_key),
        CryptoJS.enc.Base64.parse(found_iv)
      )

      if (!decrypted_html) return []

      const $dec = load(decrypted_html)
      const phones = []

      $dec('.swiper-half-slide').each((i, el) => {
        const title = this.clean_text($dec(el).find('strong').text())
        let url = $dec(el).find('a').attr('href')

        if (url && !url.startsWith('http')) {
          url = this.base_url + (url.startsWith('/') ? url : '/' + url)
        }

        if (title) {
          phones.push({ title, url })
        }
      })

      return phones
    } catch (e) {
      return []
    }
  }

  async detail({ url }) {
    try {
      const res = await axios.get(url, { headers: this.headers })
      const $ = load(res.data)

      const title = this.clean_text($('h1.section.nobor').text()) || 'Unknown Device'
      const img = $('.specs-photo-main img').attr('src') || ''

      const specs = []

      $('#specs-list table').each((i, table) => {
        const category = this.clean_text($(table).find('th').text()).toUpperCase()
        if (!category) return

        const data = []
        $(table)
          .find('tr')
          .each((j, tr) => {
            const label = this.clean_text($(tr).find('.ttl').text())
            const value = this.clean_text($(tr).find('.nfo').text())
            if (value) {
              data.push({ label: label || 'Info', value })
            }
          })

        if (data.length > 0) {
          specs.push({ category, data })
        }
      })

      return { title, specs, img }
    } catch (e) {
      return null
    }
  }
}

async function handler({ sock, m, jid }) {
  // biar konsisten kayak plugin kamu
  if (!textOnlyMessage(m)) return

  const query = m.text.split(' ').slice(1).join(' ').trim()

  if (!query) {
    return sendText(sock, jid, 'format: gsm <nama hp / link gsmarena>\ncontoh: gsm infinix hot 50', m)
  }

  const scraper = new GsmScraper()
  let detailUrl = query
  const isSearch = !query.includes('gsmarena.com')

  if (isSearch) {
    try {
      const results = await scraper.search({ query })
      if (!results || results.length === 0) {
        return sendText(sock, jid, 'phone not found', m)
      }
      detailUrl = results[0].url
    } catch (e) {
      return sendText(sock, jid, `search error: ${e.message}`, m)
    }
  }

  try {
    const details = await scraper.detail({ url: detailUrl })
    if (!details) return sendText(sock, jid, 'failed to fetch specs', m)

    let caption = '```GSM ARENA FULL SPECS```\n'
    caption += `*${details.title}*\n\n`

    for (const section of details.specs) {
      caption += `*${section.category}*\n`
      for (const item of section.data) {
        caption += `• ${item.label}: ${item.value}\n`
      }
      caption += '\n'
    }

    if (details.img) {
      await sock.sendMessage(
        jid,
        {
          image: { url: details.img },
          caption,
        },
        { quoted: m }
      )
    } else {
      await sendText(sock, jid, caption, m)
    }
  } catch (e) {
    await sendText(sock, jid, `error: ${e.message}`, m)
  }
}

handler.pluginName = 'gsm arena'
handler.command = ['gsm', 'hp']
handler.category = ['search']
handler.description =
  'search & tampilkan spesifikasi lengkap hp dari gsmarena (nama hp atau link gsmarena)'
handler.meta = {
  fileName: 'search-gsm.js',
  version: '1.0',
  author: botInfo?.an || 'Kado',
}

export default handler