import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { emailCopies } from '@/lib/emailCopies';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';

// Shows one sent email exactly as it went out. Emails sent before the body
// was saved (15 Dec 2026) only have their details.

type Props = { logId: string | null; onClose: () => void };

// Links in the email open in a new tab instead of inside the preview frame.
const withNewTabLinks = (html: string) =>
  /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, (m) => `${m}<base target="_blank" />`)
    : `<base target="_blank" />${html}`;

export default function EmailPreviewDialog({ logId, onClose }: Props) {
  const { data: log, isLoading, isError } = useQuery({
    queryKey: ['email-log-preview', logId],
    enabled: !!logId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('email_send_log').select('*').eq('id', logId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const meta = (log?.metadata ?? {}) as Record<string, any>;
  const copies = log ? emailCopies(log) : { cc: [], bcc: [] };
  const to = log?.recipient_email === 'internal-team' && Array.isArray(meta.to) ? meta.to.join(', ') : log?.recipient_email;

  return (
    <Dialog open={!!logId} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl w-[calc(100vw-1.5rem)] max-h-[90vh] flex flex-col gap-3 p-4 sm:p-6">
        <DialogHeader className="text-left space-y-2">
          <DialogTitle className="text-base sm:text-lg pr-6 break-words">
            {isLoading ? 'Loading email...' : log?.subject || log?.template_name || 'Email'}
          </DialogTitle>
          <DialogDescription asChild>
            <div className="text-sm text-muted-foreground space-y-1">
              {log && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="text-xs font-normal">{log.template_name}</Badge>
                    <Badge className={log.status === 'sent' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}>{log.status}</Badge>
                    <span className="text-xs">{new Date(log.created_at).toLocaleString()}</span>
                  </div>
                  <p className="break-words">To: {to}</p>
                  {copies.cc.length > 0 && <p className="break-words">CC: {copies.cc.join(', ')}</p>}
                  {copies.bcc.length > 0 && <p className="break-words">BCC: {copies.bcc.join(', ')}</p>}
                  {log.error_message && <p className="text-red-600 break-words">{log.error_message}</p>}
                </>
              )}
            </div>
          </DialogDescription>
        </DialogHeader>

        {isError && <p role="alert" className="text-sm text-red-600">Could not load this email. Please try again.</p>}

        {log && (log.html ? (
          <iframe
            title="Email preview"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            srcDoc={withNewTabLinks(log.html)}
            className="w-full flex-1 min-h-[55vh] rounded-md border bg-white"
          />
        ) : (
          <div className="rounded-md border bg-muted/40 p-4 space-y-2 text-sm">
            {meta.message && <p className="whitespace-pre-wrap text-foreground">{meta.message}</p>}
            <p className="text-muted-foreground">
              This email was sent before previews were saved, so its content can't be shown. Emails sent from now on open in full here.
            </p>
          </div>
        ))}
      </DialogContent>
    </Dialog>
  );
}
