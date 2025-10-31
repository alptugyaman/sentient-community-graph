import { useState } from "react"
import type { ChangeEvent, FormEvent, JSX } from "react"

import type { CommunityUser } from "../types/community"

const avatarBaseUrl = "https://api.dicebear.com/9.x/adventurer/svg?size=96&backgroundColor=transparent&seed="

export function UserForm({ existingUsers, onSubmit }: UserFormProps): JSX.Element {
  const [formState, setFormState] = useState<FormState>({
    username: "",
    avatarUrl: "",
  })
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)

    if (isSubmitting) return

    const validation = validateFormState({ formState, existingUsers })
    if (!validation.isValid) {
      setErrorMessage(validation.message ?? "Please check the form fields.")
      return
    }

    const user = createCommunityUser({ formState })
    setIsSubmitting(true)

    try {
      await Promise.resolve(onSubmit({ user }))
      setFormState({ username: "", avatarUrl: "" })
    } catch (error) {
      console.error("Could not add user:", error)
      setErrorMessage("We couldn't save this member. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target
    setFormState((previous) => ({ ...previous, [name]: value }))
  }

  return (
    <form className="form-card" onSubmit={handleSubmit} aria-label="Add yourself to the graph">
      <header className="form-header">
        <h2 className="form-title">Drop your pin</h2>
        <p className="form-subtitle">Claim a spot with an X handle and an avatar URL.</p>
      </header>

      <div className="form-grid">
        <label className="field">
          <span className="label">Username</span>
          <input
            required
            name="username"
            value={formState.username}
            onChange={handleInputChange}
            className="input"
            placeholder="@username"
          />
        </label>

        <label className="field">
          <span className="label">Avatar URL</span>
          <input
            name="avatarUrl"
            value={formState.avatarUrl}
            onChange={handleInputChange}
            className="input"
            placeholder="Leave blank for a generative avatar"
          />
        </label>
      </div>

      {Boolean(errorMessage) && <p className="helper-text" style={{ color: "#f77" }}>{errorMessage}</p>}

      <div className="actions">
        <button type="submit" className="button" disabled={isSubmitting} aria-busy={isSubmitting}>
          {isSubmitting ? "Saving..." : "Pin to map"}
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => setFormState({ username: "", avatarUrl: "" })}
          disabled={isSubmitting}
        >
          Reset
        </button>
      </div>
    </form>
  )
}

function validateFormState({ formState, existingUsers }: ValidateFormStateParams): ValidationResult {
  const trimmedUsername = formState.username.trim()
  if (!trimmedUsername) return { isValid: false, message: "Username cannot be empty." }

  const normalizedId = createUserId({ username: trimmedUsername })
  const isDuplicated = existingUsers.some((user) => user.id === normalizedId)
  if (isDuplicated) return { isValid: false, message: "This username is already on the graph." }

  return { isValid: true }
}

function createCommunityUser({ formState }: CreateCommunityUserParams): CommunityUser {
  const normalizedId = createUserId({ username: formState.username })
  const trimmedAvatar = formState.avatarUrl.trim()
  const avatarUrl = trimmedAvatar || `${avatarBaseUrl}${encodeURIComponent(formState.username || normalizedId)}`
  const displayUsername = sanitizeDisplayUsername({ username: formState.username })

  return {
    id: normalizedId,
    username: displayUsername,
    avatarUrl,
    tier: "peripheral",
    connections: [],
  }
}

function createUserId({ username }: CreateUserIdParams): string {
  return username
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9\u00C0-\u017F]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .replace(/-{2,}/g, "-")
}

function sanitizeDisplayUsername({ username }: SanitizeDisplayUsernameParams): string {
  const trimmed = username.trim()
  if (!trimmed) return ""
  return trimmed.replace(/^@/, "")
}

export interface UserFormProps {
  existingUsers: CommunityUser[]
  onSubmit: (params: OnSubmitParams) => Promise<void> | void
}

interface OnSubmitParams {
  user: CommunityUser
}

interface FormState {
  username: string
  avatarUrl: string
}

interface ValidateFormStateParams {
  formState: FormState
  existingUsers: CommunityUser[]
}

interface ValidationResult {
  isValid: boolean
  message?: string
}

interface CreateCommunityUserParams {
  formState: FormState
}

interface CreateUserIdParams {
  username: string
}

interface SanitizeDisplayUsernameParams {
  username: string
}

