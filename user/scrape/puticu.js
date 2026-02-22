import axios from 'axios'
import { fileTypeFromBuffer } from 'file-type'

export const uploaderPuticu = async (buffer) => {
  if (!buffer || !buffer.length) throw new Error('Empty buffer')

  const type = await fileTypeFromBuffer(buffer)
  if (!type) throw new Error('Unknown file type')

  const res = await axios.put(
    'https://put.icu/upload/',
    buffer,
    {
      headers: {
        'Content-Type': type.mime,
        'Accept': 'application/json'
      },
      maxBodyLength: Infinity,
      maxContentLength: Infinity
    }
  )

  const json = res.data
  if (!json?.direct_url) throw new Error('Upload gagal')

  return json.direct_url.trim()
}

export default uploaderPuticu