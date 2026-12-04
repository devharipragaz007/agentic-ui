type ActionConfirmProps = {
  transcript: string
  onConfirm: () => void
  onCancel: () => void
}

export function ActionConfirm({ transcript, onConfirm, onCancel }: ActionConfirmProps) {
  return (
    <div
      className="action-confirm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-confirm-title"
      aria-describedby="action-confirm-detail"
    >
      <h3 id="action-confirm-title">Confirm this action?</h3>
      <p id="action-confirm-detail">{transcript}</p>
      <div className="form-actions">
        <button
          type="button"
          onClick={() => {
            onConfirm()
          }}
        >
          Confirm
        </button>
        <button
          type="button"
          onClick={() => {
            onCancel()
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
