type ActionNoticeProps = {
  notice: string | null
}

export function ActionNotice({ notice }: ActionNoticeProps) {
  if (notice === null) {
    return null
  }
  return <p role="alert">{notice}</p>
}
