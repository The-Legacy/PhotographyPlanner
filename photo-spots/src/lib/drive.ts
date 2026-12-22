/** A file or folder in Google Drive. Only its id is kept; addresses are built from it. */
export type DriveItem = { id: string; folder?: boolean; key?: string }

const ID = /^[\w-]{10,100}$/

/** Finds the Drive links in pasted text. `skipped` counts links that aren't Drive files or folders. */
export function parseDriveLinks(text: string): { items: DriveItem[]; skipped: number } {
  const items: DriveItem[] = []
  let skipped = 0
  for (const word of text.split(/[\s,]+/).filter(Boolean)) {
    const item = parseOne(word)
    if (!item) skipped++
    else if (!items.some((x) => x.id === item.id)) items.push(item)
  }
  return { items, skipped }
}

function parseOne(link: string): DriveItem | null {
  let url: URL
  try {
    url = new URL(link)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.hostname !== 'drive.google.com') return null
  const folder = url.pathname.match(/\/folders\/([^/]+)/)?.[1]
  const id = folder ?? url.pathname.match(/\/file\/(?:u\/\d+\/)?d\/([^/]+)/)?.[1] ?? url.searchParams.get('id')
  const key = url.searchParams.get('resourcekey') // some older shared files need this
  return driveItem({ id, folder: !!folder, key })
}

/** Accepts only well-formed ids, so nothing else can end up in an address. */
export function driveItem(x: { id?: unknown; folder?: unknown; key?: unknown }): DriveItem | null {
  if (typeof x.id !== 'string' || !ID.test(x.id)) return null
  return { id: x.id, ...(x.folder === true && { folder: true }), ...(typeof x.key === 'string' && /^[\w-]+$/.test(x.key) && { key: x.key }) }
}

const withKey = (url: string, d: DriveItem) => (d.key ? `${url}${url.includes('?') ? '&' : '?'}resourcekey=${d.key}` : url)
export const driveLink = (d: DriveItem) => withKey(d.folder ? `https://drive.google.com/drive/folders/${d.id}` : `https://drive.google.com/file/d/${d.id}/view`, d)
export const driveThumb = (d: DriveItem) => withKey(`https://drive.google.com/thumbnail?id=${d.id}&sz=w800`, d)
