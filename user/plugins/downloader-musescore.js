import axios from 'axios';
import { delay } from 'baileys';
import { react, botInfo } from '#helper';
import { NanomidiScraper } from '../scrape/musescore.js';

const scraper = new NanomidiScraper();

async function handler({ m, jid, sock, text, q }) {
    const input = text || q || m?.text || m?.quoted?.text || '';
    
    if (!input) {
        return sock.sendMessage(jid, {
            text: `❌ *Cara Penggunaan:*\n\n.mscore <link> [format]\n\n*Format:*\n• midi - Download MIDI (default)\n• mp3  - Download MP3\n• pdf  - Download PDF\n\n*Contoh:*\n.mscore https://musescore.com/...\n.mscore https://musescore.com/... mp3\n\n*Support:*\n• Semua link Musescore\n• Download tanpa login`
        }, { quoted: m });
    }

    const parts = input.trim().split(/\s+/);
    const url = parts[0];
    const format = (parts[1] || 'midi').toLowerCase();
    
    if (!['midi', 'mp3', 'pdf'].includes(format)) {
        return sock.sendMessage(jid, { text: '❌ Format harus midi, mp3, atau pdf!' }, { quoted: m });
    }

    if (!url.includes('musescore.com')) {
        return sock.sendMessage(jid, { text: '❌ Link harus dari musescore.com!' }, { quoted: m });
    }

    try {
        await react(sock, m, '🎵');
        await sock.sendMessage(jid, { text: '⏳ *Mengunduh dari MuseScore...*\n🔍 Bypass Cloudflare...' }, { quoted: m });

        let result;
        if (format === 'midi') result = await scraper.downloadMidi(url);
        else if (format === 'mp3') result = await scraper.downloadMp3(url);
        else result = await scraper.downloadPdf(url);

        if (!result?.success) {
            throw new Error(result?.message || 'Gagal mendownload');
        }

        const { title, artist, download_url, file_size } = result.data;

        await react(sock, m, '📥');
        await sock.sendMessage(jid, { 
            text: `✅ *Berhasil!*\n\n🎵 Judul: ${title || 'Unknown'}\n👤 Artist: ${artist || 'Unknown'}\n📦 Format: ${format.toUpperCase()}\n📊 Size: ${formatFileSize(file_size)}\n\n⏳ *Mengirim file...*`
        }, { quoted: m });

        const fileBuffer = await axios.get(download_url, {
            responseType: 'arraybuffer',
            timeout: 60000
        }).then(res => Buffer.from(res.data));

        if (format === 'mp3') {
            await sock.sendMessage(jid, {
                audio: fileBuffer,
                mimetype: 'audio/mpeg',
                fileName: `${title || 'musescore'}.mp3`
            }, { quoted: m });
        } else if (format === 'pdf') {
            await sock.sendMessage(jid, {
                document: fileBuffer,
                mimetype: 'application/pdf',
                fileName: `${title || 'musescore'}.pdf`
            }, { quoted: m });
        } else {
            await sock.sendMessage(jid, {
                document: fileBuffer,
                mimetype: 'audio/midi',
                fileName: `${title || 'musescore'}.mid`
            }, { quoted: m });
        }

        await react(sock, m, '✅');

    } catch (e) {
        console.error('❌ MuseScore download error:', e);
        await react(sock, m, '❌');
        
        let errorMsg = e.message;
        if (errorMsg.includes('404')) {
            errorMsg = 'Score tidak ditemukan!';
        } else if (errorMsg.includes('403')) {
            errorMsg = 'Gagal bypass Cloudflare, coba lagi!';
        } else if (errorMsg.includes('timeout')) {
            errorMsg = 'Server lambat, coba lagi!';
        } else if (errorMsg.includes('token')) {
            errorMsg = 'Gagal generate token, coba lagi!';
        }
        
        await sock.sendMessage(jid, { text: `❌ Gagal: ${errorMsg}` }, { quoted: m });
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

handler.pluginName = 'MuseScore Downloader';
handler.description = 'Download MIDI/MP3/PDF dari MuseScore';
handler.command = ['mscore']
handler.category = ['downloader'];

handler.meta = {
    fileName: 'downloader-musescore.js',
    version: '1.0.2',
    author: 'Kado',
    note: 'Download dari MuseScore pake Nanomidi API'
};

export default handler;