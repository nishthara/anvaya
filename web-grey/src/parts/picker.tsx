import { useEffect, useRef } from 'react'
import { FILE_TYPES } from '../../../web/src/flows'
import type { Picked } from '../../../web/src/flows'
import { useWords } from '../copy'

interface PickerProps {
  kind: 'picture' | 'page'
  files: Picked[]
  add: (files: File[], kind: 'picture' | 'page') => void
  remove: (key: string) => void
  /** How wide a picture is for its height, once the phone knows. */
  hasShape?: (key: string, shape: number) => void
  /** Which flow this is part of. It begins the names of the steps. */
  part?: 'post' | 'reply'
}

/** Taking or choosing pictures and films, and seeing what was chosen. */
export function Picker({ kind, files, add, remove, hasShape, part = 'post' }: PickerProps) {
  const copy = useWords()
  const pictures = FILE_TYPES.picture.join()
  const take = (some: File[]) => {
    add(some, kind)
  }
  return (
    <div className="col">
      <p className="small soft">{copy.post.about[kind]}</p>
      <div className="chips">
        <Take name={copy.post.take[kind]} accept={pictures} camera take={take} />
        {kind === 'picture' && <Take name={copy.post.film} accept="video/*" camera take={take} />}
        <Take
          name={copy.post.choose}
          accept={kind === 'picture' ? [pictures, ...FILE_TYPES.video].join() : pictures}
          take={take}
          step={`${part}.choose-${kind}`}
        />
      </div>
      <ul className="picked">
        {files.map((one) => (
          <li key={one.key} data-step={`${part}.file`}>
            <Preview {...one} hasShape={(shape) => hasShape?.(one.key, shape)} />
            <button
              className="plain"
              aria-label={copy.post.removeWhat[one.kind]}
              onClick={() => {
                remove(one.key)
              }}
            >
              {copy.post.remove}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

interface TakeProps {
  name: string
  accept: string
  /** `front`: for a picture of oneself. */
  camera?: boolean | 'front'
  /** Only one can be chosen, not several. */
  isOne?: boolean
  disabled?: boolean
  take: (files: File[]) => void
  step?: string
}

export function Take({ name, accept, camera = false, isOne = false, disabled = false, take, step }: TakeProps) {
  return (
    <label className="chip take">
      {name}
      <input
        type="file"
        className="unseen"
        accept={accept}
        {...(camera ? { capture: camera === 'front' ? 'user' : 'environment' } : { multiple: !isOne })}
        disabled={disabled}
        onChange={({ target }) => {
          take([...(target.files ?? [])])
          // So that the same one can be chosen again.
          target.value = ''
        }}
        data-step={step}
      />
    </label>
  )
}

/** Of a photo of a page, until we know better. */
const UPRIGHT = 3 / 4

interface WholePagesProps {
  files: Picked[]
  /** By key. With it the page has its room before its picture has come, which takes a while for a large one. */
  shapes: Record<string, number>
}

/** The paper itself, whole and as wide as the phone, to check the words against. Several lie beside each other. */
export function WholePages({ files, shapes }: WholePagesProps) {
  return (
    <ul className="whole-pages">
      {files.map((one) => (
        <li key={one.key}>
          <Preview {...one} step="post.page" shape={shapes[one.key] ?? UPRIGHT} />
        </li>
      ))}
    </ul>
  )
}

interface PreviewProps extends Picked {
  step?: string
  shape?: number
  hasShape?: (shape: number) => void
}

function Preview({ kind, file, step, shape, hasShape }: PreviewProps) {
  const copy = useWords()
  const shown = useRef<HTMLImageElement & HTMLVideoElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (shown.current) shown.current.src = url
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [file])
  const label = copy.post.file[kind]
  return kind === 'video' ? (
    <video ref={shown} controls playsInline aria-label={label} />
  ) : (
    <img
      ref={shown}
      alt={label}
      style={{ aspectRatio: shape }}
      onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => hasShape?.(naturalWidth / naturalHeight)}
      data-step={step}
    />
  )
}
