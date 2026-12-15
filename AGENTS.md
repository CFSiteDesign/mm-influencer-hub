

- Every function that sends an email saves its `subject` and `html` on the `email_send_log` row (failed sends too). Why: the dashboard's email preview shows exactly what went out.
- Lists of `email_send_log` select `EMAIL_LOG_LIST_COLUMNS` (src/lib/emailLog.ts), never `*`. Why: `html` is large; only the preview dialog loads it, for one row.
- `submit-partner-application` reopens a soft-deleted applicant with the same email instead of inserting. Why: `applicants.email` is unique and dashboard deletes keep the row.
