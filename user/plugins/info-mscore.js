import { delay } from 'baileys';
import { react, botInfo } from '#helper';
import { NanomidiScraper } from '../scrape/musescore.js';

const scraper = new NanomidiScraper();

async function handler({ m, jid, sock, text, q }) {
    const input = text || q || m?.text || m?.quoted?.text || '';
    
    if (!input) {
        return sock.sendMessage(jid, { text: '❌ Masukkan link MuseScore!' }, { quoted: m });
    }

    const url = input.trim();

    try {
        await react(sock, m, '🎵');
        
        const result = await scraper.downloadMuseScore(url, 'midi', false);
        
        if (!result?.success) {
            throw new Error(result?.message || 'Gagal mendapatkan info');
        }

        const { title, artist, file_size, pages, duration } = result.data;

        const buttons = [];
        
        if (result.data.midi_url) {
            buttons.push({
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                    display_text: '🎹 MIDI',
                    copy_code: result.data.midi_url
                })
            });
        }
        
        if (result.data.mp3_url) {
            buttons.push({
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                    display_text: '🎵 MP3',
                    copy_code: result.data.mp3_url
                })
            });
        }
        
        if (result.data.pdf_url) {
            buttons.push({
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                    display_text: '📄 PDF',
                    copy_code: result.data.pdf_url
                })
            });
        }

        await sock.relayMessage(jid, {
            interactiveMessage: {
                body: {
                    text: `🎵 *MuseScore Downloader*\n\n📌 *Judul:* ${title || 'Unknown'}\n👤 *Artist:* ${artist || 'Unknown'}\n⏱️ *Durasi:* ${duration || 'Unknown'}\n📄 *Halaman:* ${pages || '-'}\n📦 *Size:* ${formatFileSize(file_size)}\n\n_Klik button untuk salin link download_`
                },
                footer: { text: botInfo?.sdn || 'Powered by Kado' },
                nativeFlowMessage: { buttons }
            }
        }, { quoted: m });

        await react(sock, m, '✅');

    } catch (e) {
        console.error('❌ MuseScore info error:', e);
        await react(sock, m, '❌');
        
        let errorMsg = e.message;
        if (errorMsg.includes('404')) {
            errorMsg = 'Score tidak ditemukan!';
        } else if (errorMsg.includes('403')) {
            errorMsg = 'Gagal bypass Cloudflare, coba lagi!';
        } else if (errorMsg.includes('token')) {
            errorMsg = 'Gagal generate token, coba lagi!';
        }
        
        await sock.sendMessage(jid, { text: `❌ Error: ${errorMsg}` }, { quoted: m });
    }
}

function formatFileSize(bytes) {
    if (!bytes) return 'Unknown';
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = bytes;
    let unitIndex = 0;
    while (size >= 1024 && unitIndex < units.length - 1) {
        size /= 1024;
        unitIndex++;
    }
    return `${size.toFixed(2)} ${units[unitIndex]}`;
}

handler.pluginName = 'MuseScore Info';
handler.description = 'Info score MuseScore';
handler.command = ['msinfo']
handler.category = ['info'];

handler.meta = {
    fileName: 'info-mscore.js',
    version: '1.0.2',
    author: 'Kado',
    note: 'Info MuseScore pake Nanomidi API'
};

export default handler;