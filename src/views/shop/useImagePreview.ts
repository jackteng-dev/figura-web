import { onScopeDispose, ref, shallowRef } from 'vue'
import { aiImageError } from '../../utils/ai.ts'
import { tr } from '../../i18n/text.ts'

function isPngOrJpeg(b: Uint8Array): boolean {
  const png =
    b.length >= 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  const jpeg = b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  return png || jpeg
}

export function useImagePreview() {
  const file = shallowRef<File | undefined>(undefined)
  const url = ref('')
  const checking = ref(false)
  const error = ref('')

  let token = 0
  let currentUrl = ''

  function revoke() {
    if (currentUrl) {
      URL.revokeObjectURL(currentUrl)
      currentUrl = ''
    }
  }

  function reset() {
    revoke()
    file.value = undefined
    url.value = ''
    error.value = ''
  }

  function clear() {
    token++
    reset()
    checking.value = false
  }

  async function select(files: FileList | null) {
    const my = ++token
    reset()
    checking.value = false

    if (!files || files.length === 0) return
    if (files.length !== 1) {
      error.value = tr('一次只能選擇一張圖片。')
      return
    }

    const picked = files[0]
    const msg = aiImageError(picked)
    if (msg) {
      error.value = msg
      return
    }

    checking.value = true
    try {
      const head = new Uint8Array(await picked.slice(0, 8).arrayBuffer())
      if (my !== token) return
      if (!isPngOrJpeg(head)) throw new Error('bad magic')

      const blobUrl = URL.createObjectURL(picked)
      currentUrl = blobUrl
      const img = new Image()
      img.src = blobUrl
      await img.decode()
      if (my !== token) return
      file.value = picked
      url.value = blobUrl
    } catch {
      if (my !== token) return
      revoke()
      error.value = tr('無法讀取圖片，請換一張試試。')
    } finally {
      if (my === token) checking.value = false
    }
  }

  onScopeDispose(clear)

  return { file, url, checking, error, select, clear }
}
