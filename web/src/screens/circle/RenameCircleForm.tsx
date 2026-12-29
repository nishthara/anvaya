import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field } from '../../components/ui/Field'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface RenameCircleFormProps {
  circleId: string
  currentName: string
  onRenamed: (name: string) => void
}

function errorMessage(code: string): string {
  return (en.errors as Record<string, string>)[code] ?? en.errors.internal
}

export function RenameCircleForm({ circleId, currentName, onRenamed }: RenameCircleFormProps) {
  const [name, setName] = useState(currentName)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setError(null)
    setLoading(true)
    const result = await call('renameCircle', { circleId, name: name.trim() })
    setLoading(false)
    if (!result.ok) {
      setError(errorMessage(result.error))
      return
    }
    onRenamed(name.trim())
  }

  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
      <div style={{ flex: 1 }}>
        <Field id="rename" label={en.fields.circleName} value={name} onChange={setName} />
      </div>
      {error !== null && (
        <p className="screen-error" role="alert">
          {error}
        </p>
      )}
      <Button
        type="button"
        loading={loading}
        disabled={!name.trim() || name.trim() === currentName}
        onClick={() => {
          void save()
        }}
      >
        {en.manageCircle.renameSave}
      </Button>
    </div>
  )
}
