// The Email Send Log keeps the full HTML of each email (since 15 Dec 2026).
// Lists never load it: they read these columns, and the preview fetches the
// body of the one email that was opened.
export const EMAIL_LOG_LIST_COLUMNS =
  'id, recipient_email, template_name, status, error_message, metadata, created_at, subject';
